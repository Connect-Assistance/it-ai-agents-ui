# `GET /metrics/costs` — contrato que espera el panel

v1.0 · 12 de noviembre de 2026 · para el repo `it-ai-agents` (backend)

La sección **Costos** del Dashboard ya está en el panel (`src/components/CostsSection.jsx`)
y consume este endpoint. Mientras no exista, la sección **no se muestra** y el dashboard
sigue funcionando igual — mismo criterio que `CCMetrics`. No hay que coordinar despliegues.

## De dónde sale el dato

No se estima nada. ElevenLabs manda el costo real de cada llamada en el webhook y
ya está guardado en `conversations.raw_payload`:

| Campo en `raw_payload.metadata` | Qué es |
|---|---|
| `cost_fiat` | USD de la llamada |
| `charging.llm_price` | parte de LLM |
| `charging.platform_price` | parte de voz, transcripción y plataforma |
| `cost` | créditos de ElevenLabs |
| `charging.tier` | plan (`growing_business`) |
| `charging.llm_usage…model_usage` | modelos y tokens por llamada |

Verificado el 12 de noviembre: 1,598 llamadas de Ana desde septiembre lo traen, sin huecos.

## Petición

```
GET /metrics/costs?agent_id=<uuid>&bucket=month&limit=12&tz=America/Puerto_Rico
```

| Parámetro | Valores | Por omisión |
|---|---|---|
| `agent_id` | uuid de `agents.id` | obligatorio |
| `bucket` | `week` · `month` · `year` | `month` |
| `limit` | periodos a devolver, el más reciente al final | 12 |
| `tz` | zona para cortar los periodos | `America/Puerto_Rico` |

## Respuesta

```json
{
  "agent": { "id": "e52996a1-…", "name": "Ana" },
  "bucket": "month",
  "currency": "USD",
  "series": [
    { "period": "2026-11", "label": "nov 2026", "calls": 496, "minutes": 2083,
      "usd_total": 1836.15, "usd_llm": 1670.66, "usd_voice": 165.48,
      "usd_per_call": 3.702, "credits": 11050122, "llm_pct": 91.0 }
  ],
  "totals": { "calls": 1598, "minutes": 5993, "usd_total": 4397.47,
              "usd_llm": 3922.22, "usd_voice": 475.23,
              "usd_per_call": 2.752, "credits": 26383813 }
}
```

`series` va del periodo más antiguo al más reciente: el panel toma el último para las
tarjetas y pinta la serie completa en la barra apilada.

## SQL

Probado contra producción el 12 de noviembre. `$2` es `month`, `week` o `year`.

```sql
with base as (
  select
    date_trunc($2, c.started_at at time zone $3)                                   as periodo,
    (c.raw_payload->'metadata'->>'cost_fiat')::numeric                             as usd,
    coalesce((c.raw_payload->'metadata'->'charging'->>'llm_price')::numeric, 0)      as usd_llm,
    coalesce((c.raw_payload->'metadata'->'charging'->>'platform_price')::numeric, 0) as usd_voice,
    coalesce((c.raw_payload->'metadata'->>'cost')::numeric, 0)                       as creditos,
    coalesce(c.duration_secs, 0)                                                     as secs
  from conversations c
  where c.agent_id = $1
    and c.raw_payload->'metadata'->>'cost_fiat' is not null
    and coalesce(c.is_test, false) = false
)
select
  periodo,
  count(*)                                      as calls,
  round(sum(secs) / 60.0)                       as minutes,
  round(sum(usd), 2)                            as usd_total,
  round(sum(usd_llm), 2)                        as usd_llm,
  round(sum(usd_voice), 2)                      as usd_voice,
  round(sum(usd) / nullif(count(*), 0), 3)      as usd_per_call,
  round(sum(creditos))                          as credits,
  round(100 * sum(usd_llm) / nullif(sum(usd), 0), 1) as llm_pct
from base
group by periodo
order by periodo desc
limit $4;
```

Invertir el orden antes de responder, para que el panel reciba el más reciente al final.

`period` y `label` se arman sobre `periodo`:

| bucket | `period` | `label` |
|---|---|---|
| `week` | `to_char(periodo,'IYYY-"W"IW')` | `to_char(periodo,'DD Mon')` |
| `month` | `to_char(periodo,'YYYY-MM')` | `to_char(periodo,'Mon YYYY')` |
| `year` | `to_char(periodo,'YYYY')` | `to_char(periodo,'YYYY')` |

## Detalles que no son obvios

**Excluir las de prueba.** `is_test = true` descarta 14 llamadas de octubre. Sin ese
filtro el costo por llamada del mes sale $2.483 en vez de $2.503.

**No usar `metrics_daily` ni `metrics_monthly`.** No tienen costo y agregarles columnas
obliga a reprocesar histórico. Esta consulta sale directo de `conversations` y es
suficientemente rápida; si más adelante pesa, la salida es una vista materializada por
agente y mes, no columnas nuevas en esas tablas.

**`cost_fiat` ya viene en USD**, no en centavos ni en créditos. Los créditos van aparte
en `cost` y solo se muestran como referencia del consumo del plan.

**`charging.platform_price` puede venir nulo** en llamadas muy cortas o fallidas; por eso
el `coalesce`. `cost_fiat` nulo significa que ElevenLabs todavía no cerró el cobro de esa
llamada — esas se excluyen, no se cuentan como cero.

## Lo que este dato deja ver

Medido el 12 de noviembre, Ana:

| Mes | Llamadas | Costo | Por llamada | % LLM |
|---|---|---|---|---|
| Septiembre | 95 | $40.72 | $0.43 | 72.5% |
| Octubre | 1,007 | $2,520.60 | $2.50 | 88.2% |
| Noviembre (11 días) | 496 | $1,836.15 | $3.70 | 91.0% |

El costo por llamada subió 8.6 veces desde septiembre y el 91% es LLM. La voz se mantuvo
plana. Los tokens de entrada por turno pasaron de 17,500 a 59,000 en el mismo periodo, que
es el tamaño del system prompt reenviado en cada turno. Por eso la tarjeta de LLM lleva ese
texto en el tooltip: la cifra crece con el prompt, no con la duración de la llamada.
