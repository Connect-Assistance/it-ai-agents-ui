import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PhoneCall, MessageSquare, Radio, CheckCircle2, Sparkles, Save, X, Loader2, AlertTriangle, GripVertical, Info, Download, Search, ChevronDown, Calendar, MoreHorizontal } from 'lucide-react';
import { FunnelChart, Funnel, LabelList, Tooltip, ResponsiveContainer, Cell, BarChart, Bar, XAxis, YAxis, PieChart, Pie, LineChart, Line, Legend } from 'recharts';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, rectSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useAgent, AGENTS } from '../hooks/useAgent';
import {
  getMetrics,
  getMetricsV2, listFunnels, suggestFunnels, reorderFunnels, buildFunnel,
  buildFixedFunnel, saveFunnel, deleteFunnel, computeFunnel, funnelDetail, updateFunnelPrefs,
} from '../lib/api';
import { todayIn, addDays } from '../lib/tz';
import { getFunnelPrefs, setFunnelPrefs } from '../lib/funnelPrefs';
import { toolLabel } from '../lib/toolLabels';
import { construirSugerencias } from '../lib/funnelSuggestions';
import { PageLoader } from '../components/Spinner';
import SectionLoader from '../components/SectionLoader';
import { useSTC } from '../lib/stc.js';
import './Metrics.css';
import STCSelector from '../components/STCSelector'
// Ana llama desde Puerto Rico: sus días se cuentan en esa zona, no en UTC.
const ANA_TZ = 'America/Puerto_Rico';

// ============================================================================
// Punto de entrada — cada agente ve un sistema de métricas distinto:
// - Ana: el sistema portado de CPA (funnels con IA, cálculo en vivo desde
//   agent_outcome_types/conversation_voice_metadata).
// - Cualquier otro agente (Antonio, etc.): el sistema original de este
//   portal (rollups metrics_daily/metrics_monthly), SIN TOCAR — antes este
//   componente se había reemplazado por completo para todos, rompiendo la
//   vista de Antonio sin querer.
// ============================================================================
export default function Metrics() {
  const { selectedAgent } = useAgent();
  if (selectedAgent?.inbound) return <AnaMetrics />;
  return <LegacyMetrics />;
}

// ============================================================================
// ── ANA — portado de CPA (agentbox) ─────────────────────────────────────────
// ============================================================================

const CATEGORY_ICON = { voice: PhoneCall, chat: MessageSquare, hybrid: Radio };
function fmtDate(d) {
    return d.toISOString().slice(0, 10);
}
const PRESETS = [
    { value: 'week', label: 'Semanal', days: 7 },
    { value: 'biweek', label: 'Quincenal', days: 15 },
    { value: 'month', label: 'Mensual', days: 30 },
    { value: 'custom', label: 'Personalizado' },
];
// Rampa monocroma del color "señal" (teal) — un solo tono con variaciones,
// para que el color no compita con los números.
const FUNNEL_COLORS = ['#1A73E8', '#4a90ed', '#7aaef2', '#a9cbf7', '#d4e5fb'];
// Debe coincidir con CURATED_COLORS del backend (metrics-funnels.js)
const CARD_COLOR_PALETTE = [
    { value: '#1A73E8', label: 'Azul (panel)' },
    { value: '#0e7c68', label: 'Teal' },
    { value: '#5c4fb3', label: 'Morado' },
    { value: '#b4570b', label: 'Ámbar (atención)' },
    { value: '#b23a3a', label: 'Rojo' },
    { value: '#5f6368', label: 'Gris' },
    { value: '#16202b', label: 'Tinta' },
];
const BAR_DEFAULT = '#1A73E8';
const RESTO_GRAY = '#d5dbe2';
// Genera tonos más claros de un color base (para las categorías de un pastel
// cuando la tarjeta tiene un color propio) — mezcla hacia blanco en pasos.
function shadesOf(hex, count) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    const shades = [];
    for (let i = 0; i < count; i++) {
        const t = count <= 1 ? 0 : i / (count - 1) * 0.7; // hasta 70% hacia blanco
        const mix = (c) => Math.round(c + (255 - c) * t);
        shades.push(`#${[mix(r), mix(g), mix(b)].map(v => v.toString(16).padStart(2, '0')).join('')}`);
    }
    return shades;
}
// "Fallos de comprensión o audio (E-06)" → "E-06"; "PO creada" → "PO creada"
// (se recorta si no trae código, para que el eje no crezca).
// Las etiquetas de las etapas repiten las mismas palabras en cada fila
// ("Llega a member_lookup", "member_lookup: intentos"), y ese texto común se
// come el ancho del eje dejando cortada justo la parte que distingue a cada
// barra. Se quitan los prefijos/sufijos repetidos y los prefijos técnicos
// largos; el nombre completo sigue disponible en el tooltip.
// Una vista solo sirve si de verdad trae datos. El generador deduce las
// sugerencias del system prompt, así que puede proponer etapas sobre
// herramientas o resultados que el agente tiene configurados pero nunca usa:
// el bloque se guardaba igual y quedaba en cero para siempre. Mismo criterio
// para lo sugerido y para lo construido a mano.
function evaluarVista(stages) {
    const etapas = stages || [];
    const calculables = etapas.filter(s => s.type !== 'unavailable');
    const noCalculable = etapas.length > 0 && calculables.length === 0;
    const sinDatos = !noCalculable && calculables.length > 0
        && calculables.every(s => !Number(s.count));
    return { noCalculable, sinDatos, sirve: etapas.length > 0 && !noCalculable && !sinDatos };
}
function cleanStageLabel(label) {
    let t = String(label || '').trim();
    t = t.replace(/^llega\s+a\s+/i, '');            // "Llega a member_lookup"
    t = t.replace(/\s*:\s*intentos?\s*$/i, '');     // "member_lookup: intentos"
    t = t.replace(/\s*:\s*i\.{2,}\s*$/i, '');       // restos de "…: i..."
    t = t.trim();
    // Lo que queda suele ser el nombre técnico de una herramienta
    // (`member_lookup`, `start_procedure`, `documentar_llamada_prod`): se
    // traduce con el mismo diccionario que usa el Dashboard. Antes aquí solo
    // se acortaba el prefijo de Google Maps y el resto se mostraba crudo.
    const legible = toolLabel(t);
    if (legible !== t) return legible;
    t = t.replace(/^GoogleMapsMCP_/i, 'GMaps_');    // prefijo técnico largo
    t = t.replace(/^GMapsPRD_/i, 'GMaps_');
    return t.trim() || String(label || '');
}

function shortOutcomeLabel(label) {
    const code = label?.match(/\(([A-Z]-\d+)\)/)?.[1];
    if (code)
        return code;
    // Los resultados de Ana no traen códigos (E-06): son nombres como
    // "Sin interacción" o "member_lookup: ...". Se recorta más largo que en
    // CPA y el eje se ensancha, para que no queden cortados por la izquierda.
    let clean = cleanStageLabel((label || '').replace(/\s*\([^)]*\)\s*$/, ''));
    if (clean.length <= 24) return clean;
    // Cortar en el último separador antes del límite, para no partir palabras.
    const cut = clean.slice(0, 23);
    const sep = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('_'));
    return (sep > 12 ? cut.slice(0, sep) : cut) + '…';
}
// Leyenda sutil al lado del gráfico: traduce los códigos del eje sin
// obligar a pasar el mouse por cada barra.
function CodeLegend({ items }) {
    const withCode = items.filter(i => /^[A-Z]-\d+$/.test(i.code));
    if (withCode.length === 0)
        return null;
    return (<ul className="metrics-code-legend">
      {withCode.map(i => (<li key={i.code}>
          <span className="metrics-code-legend-code">{i.code}</span>
          <span className="metrics-code-legend-label">{i.label.replace(/\s*\([A-Z]-\d+\)\s*$/, '')}</span>
        </li>))}
    </ul>);
}
function OutcomesBarChart({ outcomes }) {
    const [showAll, setShowAll] = useState(false);
    const withData = outcomes.filter(o => o.count > 0);
    const visible = showAll ? outcomes : (withData.length > 0 ? withData : outcomes.slice(0, 3));
    // recharts pinta las categorías de abajo hacia arriba en un BarChart
    // vertical — se invierte el array para que el primero (display_order más
    // bajo) quede arriba, como se lee normalmente.
    // El eje muestra solo el código (E-06, PO, …) para no gastar un tercio del
    // ancho en texto; el nombre completo y la descripción viven en el tooltip.
    const sorted = [...visible]
        .sort((a, b) => a.display_order - b.display_order)
        .reverse()
        .map(o => ({ ...o, shortLabel: shortOutcomeLabel(o.label) }));
    const rowHeight = 26;
    const legendItems = [...sorted].reverse().map(o => ({ code: o.shortLabel, label: o.label }));
    return (<div>
      <div className="metrics-chart-with-legend">
      <ResponsiveContainer width="100%" height={sorted.length * rowHeight}>
        <BarChart data={sorted} layout="vertical" margin={{ left: 0, right: 30, top: 2, bottom: 2 }}>
          <XAxis type="number" hide allowDecimals={false}/>
          <YAxis type="category" dataKey="shortLabel" width={132} tick={{ fontSize: 11, fill: 'var(--m-muted, #5c6b7a)' }} axisLine={false} tickLine={false} interval={0}/>
          <Tooltip content={({ active, payload }) => {
            if (!active || !payload?.length)
                return null;
            const o = payload[0].payload;
            return (<div className="metrics-chart-tooltip">
                  <strong>{o.label}</strong>
                  <div>{o.count} conversaciones ({o.percentage}%)</div>
                  {o.description && <div className="metrics-chart-tooltip-desc">{o.description}</div>}
                </div>);
        }}/>
          <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={11}>
            {sorted.map((o, i) => <Cell key={i} fill={o.is_success ? BAR_DEFAULT : '#a9cbf7'}/>)}
            <LabelList dataKey="count" position="right" fontSize={11} fill="var(--m-ink, #16202b)" fontWeight={500}/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <CodeLegend items={legendItems}/>
      </div>
      {outcomes.length > visible.length ? (<button className="metrics-outcomes-toggle" onClick={() => setShowAll(true)}>
          Ver los {outcomes.length} resultados posibles →
        </button>) : withData.length > 0 && showAll ? (<button className="metrics-outcomes-toggle" onClick={() => setShowAll(false)}>
          ← Ver solo los que tienen datos
        </button>) : null}
    </div>);
}
function ChartTypeToggle({ value, onChange }) {
    const options = [
        { value: 'funnel', label: 'Embudo' },
        { value: 'bar', label: 'Barras' },
        { value: 'pie', label: 'Pastel' },
    ];
    return (<div className="metrics-chart-toggle">
      {options.map(o => (<button key={o.value} type="button" className={`metrics-chart-toggle-btn ${value === o.value ? 'metrics-chart-toggle-btn--active' : ''}`} onClick={() => onChange(o.value)}>{o.label}</button>))}
    </div>);
}
function InsightViz({ stages, visualization, color }) {
    if (visualization === 'bar')
        return <DistributionViz stages={stages} chartType="bar" color={color}/>;
    if (visualization === 'pie')
        return <DistributionViz stages={stages} chartType="pie" color={color}/>;
    if (visualization === 'distribution')
        return <DistributionViz stages={stages} chartType="auto" color={color}/>;
    return <FunnelViz stages={stages} color={color}/>;
}
function LiveIndicator({ updatedAt }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 5000);
        return () => clearInterval(t);
    }, []);
    const secs = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null;
    return (<div className="metrics-live">
      <span className="metrics-live-dot"/>
      <span>Se actualiza solo cada 30 segundos{secs != null ? ` · última vez hace ${secs} s` : ''}</span>
    </div>);
}
function StatCard({ value, unit, label, hint, tooltip, accent }) {
    const [show, setShow] = useState(false);
    return (<div className={`metrics-stat-cell ${accent ? 'metrics-stat-cell--accent' : ''}`}>
      <span className="metrics-stat-value">
        {value}
        {unit && <span className="metrics-stat-unit">{unit}</span>}
      </span>
      <span className="metrics-stat-label">
        {label}
        {hint && <span className="metrics-stat-hint"> · {hint}</span>}
        <span className="metrics-stat-info" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
          <Info size={11}/>
          {show && <div className="metrics-stat-info-tooltip">{tooltip}</div>}
        </span>
      </span>
    </div>);
}
function DistributionTooltip({ active, payload }) {
    if (!active || !payload?.length)
        return null;
    const p = payload[0]?.payload;
    if (!p)
        return null;
    return (<div className="metrics-tooltip">
      <div className="metrics-tooltip-title">{p.label}</div>
      <div className="metrics-tooltip-value">{p.count} conversaciones ({p.percentage ?? 0}%)</div>
      {Array.isArray(p.breakdown) && p.breakdown.length > 0 && (<div className="metrics-tooltip-breakdown">
          <div className="metrics-tooltip-breakdown-title">Incluye:</div>
          {p.breakdown.slice(0, 8).map((b, i) => (<div key={i} className="metrics-tooltip-breakdown-row">
              <span>{b.label}</span><span>{b.count}</span>
            </div>))}
          {p.breakdown.length > 8 && <div className="metrics-tooltip-breakdown-more">+{p.breakdown.length - 8} más</div>}
        </div>)}
    </div>);
}
function pieColor(c, i, pieShades) {
    if (c.key === '_resto')
        return RESTO_GRAY;
    return pieShades ? pieShades[i] : FUNNEL_COLORS[i % FUNNEL_COLORS.length];
}
function DistributionViz({ stages, chartType, color }) {
    const total = stages.find(s => s.type === 'base');
    const categories = stages.filter(s => s.type !== 'base' && s.type !== 'unavailable');
    const unavailable = stages.filter(s => s.type === 'unavailable');
    const allZero = categories.every(c => (c.count ?? 0) === 0);
    const usePie = chartType === 'pie' || (chartType === 'auto' && categories.length <= 5);
    const pieShades = color ? shadesOf(color, Math.max(categories.length, 1)) : null;
    const barColor = color || BAR_DEFAULT;
    return (<div>
      {total && <div className="metrics-distribution-total">Total: {total.count} conversaciones</div>}
      {categories.length > 0 && !(usePie && allZero) && (usePie ? (
        // Leyenda propia al lado (no la nativa de recharts, que apilaba los
        // nombres completos debajo y cargaba de texto la tarjeta).
        <div className="metrics-chart-with-legend">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Tooltip content={<DistributionTooltip />}/>
                <Pie data={categories} dataKey="count" nameKey="label" innerRadius={46} outerRadius={78} paddingAngle={2} cx="50%" cy="50%">
                  {categories.map((c, i) => <Cell key={i} fill={pieColor(c, i, pieShades)}/>)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <ul className="metrics-code-legend metrics-code-legend--pie">
              {categories.map((c, i) => (<li key={i}>
                  <span className="metrics-legend-dot" style={{ background: pieColor(c, i, pieShades) }}/>
                  <span className="metrics-code-legend-label">{shortOutcomeLabel(c.label)}</span>
                  <span className="metrics-legend-count">{c.count}</span>
                </li>))}
            </ul>
          </div>) : (<div className="metrics-chart-with-legend">
          <ResponsiveContainer width="100%" height={categories.length * 26}>
            <BarChart data={[...categories].reverse().map(c => ({ ...c, shortLabel: shortOutcomeLabel(c.label) }))} layout="vertical" margin={{ left: 0, right: 30, top: 2, bottom: 2 }}>
              <XAxis type="number" hide allowDecimals={false}/>
              <YAxis type="category" dataKey="shortLabel" width={132} tick={{ fontSize: 11, fill: 'var(--m-muted, #5c6b7a)' }} axisLine={false} tickLine={false} interval={0}/>
              <Tooltip content={<DistributionTooltip />}/>
              <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={11}>
                {[...categories].reverse().map((c, i) => <Cell key={i} fill={c.key === '_resto' ? RESTO_GRAY : barColor}/>)}
                <LabelList dataKey="count" position="right" fontSize={11} fill="var(--text-primary)" fontWeight={600}/>
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <CodeLegend items={categories.map(c => ({ code: shortOutcomeLabel(c.label), label: c.label }))}/>
          </div>))}
      {allZero && categories.length > 0 && (<div className="metrics-funnel-empty-note">Sin conversaciones todavía — se llenará automáticamente en cuanto haya datos.</div>)}
      {unavailable.length > 0 && (<div className="metrics-funnel-unavailable-list">
          {unavailable.map((s, i) => (<div key={i} className="metrics-funnel-unavailable-item" title={s.reason}>
              <AlertTriangle size={13}/>
              <span><strong>{s.label}</strong> — {s.reason}</span>
            </div>))}
        </div>)}
    </div>);
}
// Tooltip del embudo: además del conteo, lista qué incluye la etapa cuando
// es una agregación (ej. "Resto"). Sin esto, "Resto — 13" no dice nada.
function FunnelStageTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;
    const p = payload[0]?.payload;
    if (!p) return null;
    return (<div className="metrics-tooltip">
      <div className="metrics-tooltip-title">{p.name}</div>
      <div className="metrics-tooltip-value">{p.value} conversaciones ({p.pct ?? 0}%)</div>
      {Array.isArray(p.breakdown) && p.breakdown.length > 0 && (<div className="metrics-tooltip-breakdown">
          <div className="metrics-tooltip-breakdown-title">Incluye:</div>
          {p.breakdown.slice(0, 8).map((b, i) => (<div key={i} className="metrics-tooltip-breakdown-row">
              <span>{b.label}</span><span>{b.count}</span>
            </div>))}
          {p.breakdown.length > 8 && <div className="metrics-tooltip-breakdown-more">+{p.breakdown.length - 8} más</div>}
        </div>)}
    </div>);
}

function FunnelViz({ stages, color }) {
    const computable = stages.filter(s => s.type !== 'unavailable');
    const unavailable = stages.filter(s => s.type === 'unavailable');
    const palette = color ? shadesOf(color, Math.max(computable.length, 1)) : FUNNEL_COLORS;
    const chartData = computable.map((s, i) => ({
        name: s.label, value: s.count ?? 0,
        fill: palette[Math.min(i, palette.length - 1)],
        pct: s.percentage,
        // El desglose viaja al gráfico para que el tooltip pueda explicar qué
        // incluye una etapa agregada como "Resto" — antes solo se veía el
        // número, sin forma de saber a qué correspondía.
        breakdown: s.breakdown,
        key: s.key,
    }));
    const allZero = chartData.every(d => d.value === 0);
    return (<div>
      {chartData.length > 0 && (<div style={{ position: 'relative' }}>
          <ResponsiveContainer width="100%" height={Math.max(180, chartData.length * 56)}>
            <FunnelChart margin={{ top: 4, right: 130, bottom: 4, left: 4 }}>
              <Tooltip content={<FunnelStageTooltip />}/>
              <Funnel dataKey="value" data={chartData} isAnimationActive nameKey="name">
                <LabelList position="right" dataKey="name" stroke="none" fill="var(--text-primary)" fontSize={11}/>
                <LabelList position="center" dataKey="value" stroke="none" fill="#fff" fontSize={13} fontWeight={600}/>
                {chartData.map((entry, i) => <Cell key={i} fill={entry.fill}/>)}
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
          {allZero && (<div className="metrics-funnel-empty-note">Sin conversaciones todavía — se llenará automáticamente en cuanto haya datos.</div>)}
        </div>)}
      {unavailable.length > 0 && (<div className="metrics-funnel-unavailable-list">
          {unavailable.map((s, i) => (<div key={i} className="metrics-funnel-unavailable-item" title={s.reason}>
              <AlertTriangle size={13}/>
              <span><strong>{s.label}</strong> — {s.reason}</span>
            </div>))}
        </div>)}
    </div>);
}
function AnaMetrics() {
    // Solo se monta para agentes de llamadas entrantes (Ana, Karla), así que el
    // agente seleccionado en el selector global es siempre uno de ellos.
    const { selectedAgent } = useAgent();
    const selectedAgentId = selectedAgent?.id || null;
    const stc = useSTC();   // recarga automática al cambiar el umbral STC
    // Arranca en Semanal (7 días) para que coincida con el Dashboard. Antes
    // Métricas abría en Mensual y el Dashboard en "Hoy", así que las dos
    // secciones del mismo agente mostraban cifras distintas de entrada.
    const [preset, setPreset] = useState('week');
    const [customFrom, setCustomFrom] = useState(addDays(todayIn(ANA_TZ), -30));
    const [customTo, setCustomTo] = useState(todayIn(ANA_TZ));
    const [queryText, setQueryText] = useState('');
    const [builtFunnel, setBuiltFunnel] = useState(null);
    const [building, setBuilding] = useState(false);
    const [buildError, setBuildError] = useState('');
    const [saving, setSaving] = useState(false);
    const [openSuggestion, setOpenSuggestion] = useState(null);
    const queryClient = useQueryClient();
    const { from, to } = useMemo(() => {
        if (preset === 'custom')
            return { from: customFrom, to: customTo };
        const days = PRESETS.find(p => p.value === preset)?.days || 30;
        const t = todayIn(ANA_TZ);
        return { from: addDays(t, -days), to: t };
    }, [preset, customFrom, customTo]);
    const { data: metrics, isLoading: loadingMetrics, error: metricsError, dataUpdatedAt: metricsUpdatedAt } = useQuery({
        queryKey: ['metrics', selectedAgentId, from, to, stc],
        queryFn: () => getMetricsV2({ agent_id: selectedAgentId, granularity: 'daily', from, to }),
        enabled: !!selectedAgentId,
        refetchInterval: 30000, // se mantiene al día mientras la página sigue abierta, sin que la persona tenga que recargar
    });
    const { data: savedFunnelsData } = useQuery({
        queryKey: ['metrics-funnels', selectedAgentId],
        queryFn: () => listFunnels(selectedAgentId),
        enabled: !!selectedAgentId,
    });
    const { data: suggestedData, isLoading: loadingSuggestions } = useQuery({
        queryKey: ['metrics-funnel-suggestions', selectedAgentId],
        queryFn: () => suggestFunnels(selectedAgentId),
        enabled: !!selectedAgentId,
        staleTime: 10 * 60000, // el system prompt no cambia a cada rato — no hace falta repetir la llamada a Claude seguido
    });
    const savedFunnelsFromServer = savedFunnelsData?.items || [];
    // Las del API se deducen del system prompt y repetían lo que el equipo ya
    // tenía guardado. Se quitan esas, las duplicadas entre sí, y se suma un set
    // curado por agente sobre lo que de verdad ocurre en las llamadas.
    const suggestedFunnels = useMemo(
        () => construirSugerencias(suggestedData?.suggestions, savedFunnelsFromServer, selectedAgent?.name),
        [suggestedData, savedFunnelsFromServer, selectedAgent?.name]);
    // Orden local para que arrastrar se sienta inmediato — se resincroniza cuando
    // cambia el agente o llega data nueva del servidor (ej. tras crear/eliminar un bloque).
    const [orderedIds, setOrderedIds] = useState([]);
    useEffect(() => {
        setOrderedIds(savedFunnelsFromServer.map((f) => f.id));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedAgentId, savedFunnelsData]);
    const byId = useMemo(() => {
        const m = {};
        for (const f of savedFunnelsFromServer)
            m[f.id] = f;
        return m;
    }, [savedFunnelsFromServer]);
    const savedFunnels = orderedIds.map(id => byId[id]).filter(Boolean);
    const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
    async function handleDragEndSavedFunnels(event) {
        const { active, over } = event;
        if (!over || active.id === over.id || !selectedAgentId)
            return;
        const oldIndex = orderedIds.indexOf(String(active.id));
        const newIndex = orderedIds.indexOf(String(over.id));
        if (oldIndex === -1 || newIndex === -1)
            return;
        const next = arrayMove(orderedIds, oldIndex, newIndex);
        setOrderedIds(next); // reflejo inmediato
        try {
            await reorderFunnels(selectedAgentId, next);
        }
        catch {
            setOrderedIds(savedFunnelsFromServer.map((f) => f.id)); // si falla, vuelve al orden guardado
        }
    }
    async function handleBuildFunnel(overrideText) {
        const text = overrideText ?? queryText;
        if (!text.trim() || !selectedAgentId)
            return;
        setBuilding(true);
        setBuildError('');
        setBuiltFunnel(null);
        try {
            const res = await buildFunnel({ agent_id: selectedAgentId, query_text: text, from, to });
            setBuiltFunnel(res);
        }
        catch (err) {
            setBuildError(err?.message || 'No se pudo construir el funnel. Intenta de nuevo.');
        }
        finally {
            setBuilding(false);
        }
    }
    async function handleSaveFunnel() {
        if (!builtFunnel || !selectedAgentId || !evaluarVista(builtFunnel.stages).sirve)
            return;
        setSaving(true);
        try {
            await saveFunnel({
                agent_id: selectedAgentId, name: builtFunnel.name || queryText.slice(0, 40),
                query_text: builtFunnel.query_text, stages: builtFunnel.stages, visualization: builtFunnel.visualization,
            });
            setBuiltFunnel(null);
            setQueryText('');
            queryClient.invalidateQueries({ queryKey: ['metrics-funnels', selectedAgentId] });
        }
        catch (err) {
            setBuildError(err?.message || 'No se pudo guardar el bloque.');
        }
        finally {
            setSaving(false);
        }
    }
    async function handleDeleteFunnel(id) {
        await deleteFunnel(id);
        queryClient.invalidateQueries({ queryKey: ['metrics-funnels', selectedAgentId] });
    }
    return (<div className="metrics-page">
      <div className="metrics-topbar">
        <div className="metrics-topbar-left">
          <span className="metrics-eyebrow">Métricas</span>
          <span className="metrics-agent-name">{selectedAgent?.name || 'Ana'}</span>
        </div>

        {/* Filtros — rango de fechas */}
        <div className="metrics-filters">
          <div className="metrics-filter-group">
            {PRESETS.map(p => (<button key={p.value} className={`metrics-tab ${preset === p.value ? 'metrics-tab--active' : ''}`} onClick={() => setPreset(p.value)}>{p.label}</button>))}
          </div>
        </div>
      </div>

      <STCSelector />
      {preset === 'custom' && (<div className="metrics-custom-range">
          <label className="metrics-custom-range-field">
            <span>Desde</span>
            <input type="date" className="aws-input" value={customFrom} onChange={e => setCustomFrom(e.target.value)}/>
          </label>
          <label className="metrics-custom-range-field">
            <span>Hasta</span>
            <input type="date" className="aws-input" value={customTo} onChange={e => setCustomTo(e.target.value)}/>
          </label>
        </div>)}

      {selectedAgentId && (<>
          {loadingMetrics && !metrics ? (<PageLoader label={`Cargando métricas de ${selectedAgent?.name || ''}…`} />) : metricsError ? (<div className="empty">No se pudieron cargar las métricas. Intenta de nuevo.</div>) : (<>
              <div className="metrics-strip">
                <StatCard value={metrics?.totals?.total_conversations ?? 0} label="Conversaciones" tooltip="Total de llamadas registradas en el rango de fechas y ambiente seleccionados."/>
                <StatCard value={metrics?.totals?.answered ?? 0} label="Contestadas" tooltip="Llamadas que fueron contestadas y se desarrollaron (no quedaron sin responder ni fallaron antes de empezar)."/>
                <StatCard value={metrics?.totals?.avg_duration_secs != null ? Math.round(metrics.totals.avg_duration_secs) : 0} unit="s" label="Duración promedio" tooltip="Duración promedio de las llamadas contestadas, en segundos."/>
                <StatCard value={metrics?.totals?.success_rate != null ? metrics.totals.success_rate : 0} unit="%" accent label="Tasa de éxito" tooltip="Porcentaje de llamadas cuyo resultado está marcado como exitoso en la taxonomía de resultados del agente (ej. PO creada). Hoy se calcula igual que Contención."/>
                <StatCard value={metrics?.totals?.containment_rate != null ? metrics.totals.containment_rate : 0} unit="%" accent label="Contención" tooltip="Porcentaje de llamadas resueltas dentro del flujo del bot, sin necesidad de escalar a un agente humano."/>
                <StatCard value={metrics?.totals?.avg_sentiment_score != null ? metrics.totals.avg_sentiment_score : '—'} label="Sentimiento" hint="de −1 a +1" tooltip="Puntaje promedio de sentimiento de la llamada, en una escala de -1 (muy negativo) a +1 (muy positivo). 0 es neutral."/>
              </div>

              <div className="section">
                <h3 className="metrics-section-title">Resultados de la conversación</h3>
                {!metrics?.outcomes?.length ? (<div className="empty">Este agente no tiene resultados configurados todavía.</div>) : (<OutcomesBarChart outcomes={metrics.outcomes}/>)}
              </div>
            </>)}

          {/* Bloques guardados — el "dashboard" curado, siempre visible completo */}
          {savedFunnels.length > 0 && (<div className="section">
              <div className="metrics-section-head">
                <h3 className="metrics-section-title metrics-section-title--lg">Tus vistas guardadas</h3>
                <a href="#metrics-builder" className="metrics-section-link">Crear una vista nueva</a>
              </div>
              <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={handleDragEndSavedFunnels}>
                <SortableContext items={orderedIds} strategy={rectSortingStrategy}>
                  <div className="metrics-saved-grid">
                    {savedFunnels.map((f) => (<SortableSavedFunnelCard key={f.id} id={f.id}>
                        <SavedFunnelFullCard funnel={f} from={from} to={to} onDelete={() => handleDeleteFunnel(f.id)}/>
                      </SortableSavedFunnelCard>))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>)}

          {/* Funnels sugeridos — vitrina compacta para explorar, clic para ver en grande */}
          {selectedAgentId && (loadingSuggestions || suggestedFunnels.length > 0) && (<div className="section">
              <h3 className="metrics-section-title">Funnels sugeridos para {selectedAgent?.name}</h3>
              {loadingSuggestions ? (<div className="loading">Analizando el system prompt...</div>) : (<div className="metrics-outcome-tiles">
                  {suggestedFunnels.map((s, i) => (<button key={i} className="metrics-outcome-tile metrics-funnel-tile" onClick={() => setOpenSuggestion(s)}>
                      <span className="metrics-funnel-tile-icon"><Sparkles size={12}/></span>
                      <span className="metrics-outcome-tile-label">{s.name}</span>
                    </button>))}
                </div>)}
            </div>)}

          {/* Constructor de vistas personalizadas */}
          <div className="section metrics-builder" id="metrics-builder">
            <h3 className="metrics-section-title">Construir vista personalizada</h3>
            <textarea className="metrics-builder-input" placeholder="Ej: quiero ver cuántas llamadas terminan escaladas a un humano vs las que se resuelven solas" value={queryText} onChange={e => setQueryText(e.target.value)}/>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn-primary" disabled={!queryText.trim() || building} onClick={() => handleBuildFunnel()}>
                {building ? <><Loader2 size={13} className="spin"/> Construyendo...</> : <><Sparkles size={13}/> Construir funnel</>}
              </button>
            </div>
            {buildError && <div className="aws-gen-error" style={{ marginTop: 8 }}>{buildError}</div>}

            {builtFunnel && (() => {
              const v = evaluarVista(builtFunnel.stages);
              return (<div className="metrics-funnel-block" style={{ marginTop: 16 }}>
                <div className="metrics-funnel-block-header">
                  <span className="metrics-funnel-block-name">{builtFunnel.name}</span>
                  <button className="aws-regen-btn" disabled={saving || !v.sirve} onClick={handleSaveFunnel}
                          style={{ marginLeft: 'auto' }}
                          title={v.sirve ? 'Guardar esta vista' : 'No se puede guardar una vista sin datos'}>
                    {saving ? <><Loader2 size={12} className="spin"/> Guardando...</> : <><Save size={12}/> Guardar como bloque</>}
                  </button>
                </div>
                <div style={{ marginBottom: 10 }}>
                  <ChartTypeToggle value={builtFunnel.visualization || 'funnel'} onChange={(v2) => setBuiltFunnel({ ...builtFunnel, visualization: v2 })}/>
                </div>
                <InsightViz stages={builtFunnel.stages} visualization={builtFunnel.visualization}/>
                {(v.noCalculable || v.sinDatos) && (<div className="metrics-funnel-unavailable-list" style={{ marginTop: 10 }}>
                    <div className="metrics-funnel-unavailable-item">
                      <AlertTriangle size={13}/>
                      <span>{v.noCalculable
                        ? <>Esta vista <strong>no se puede calcular</strong>: ninguna de sus etapas corresponde a algo que este agente registre.</>
                        : <>Se calcula, pero <strong>no hay ni una conversación</strong> en este rango. Probá uno más amplio o reformulá la pregunta.</>}</span>
                    </div>
                  </div>)}
              </div>);
            })()}
          </div>

          <LiveIndicator updatedAt={metricsUpdatedAt}/>
        </>)}

      {/* Modal — ver un funnel sugerido en grande antes de guardarlo */}
      {openSuggestion && selectedAgentId && (<FunnelDetailModal suggestion={openSuggestion} agentId={selectedAgentId} from={from} to={to} onClose={() => setOpenSuggestion(null)} onSaved={() => queryClient.invalidateQueries({ queryKey: ['metrics-funnels', selectedAgentId] })}/>)}
    </div>);
}
function FunnelDetailModal({ suggestion, agentId, from, to, onClose, onSaved }) {
    const [saved, setSaved] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [vizOverride, setVizOverride] = useState(null);
    const { data, isLoading, error } = useQuery({
        queryKey: ['metrics-funnel-suggested-build', agentId, suggestion.fixed_type || suggestion.query_text, from, to],
        queryFn: () => suggestion.fixed_type
            ? buildFixedFunnel({ agent_id: agentId, fixed_type: suggestion.fixed_type, from, to })
            : buildFunnel({ agent_id: agentId, query_text: suggestion.query_text, from, to }),
    });
    const effectiveViz = vizOverride ?? data?.visualization;
    // Una sugerencia solo sirve si de verdad trae datos. El generador las deduce
    // del system prompt, así que puede proponer etapas sobre herramientas o
    // resultados que el agente tiene configurados pero nunca usa — el bloque se
    // guardaba igual y quedaba en cero para siempre. Se distinguen dos casos:
    // no se puede calcular (el backend marcó las etapas como 'unavailable') y
    // se calcula pero no hay ni una conversación en el rango.
    const { noCalculable, sinDatos, sirve } = evaluarVista(data?.stages);
    async function handleSave() {
        if (!data || !sirve)
            return;
        setSaving(true);
        setSaveError('');
        try {
            await saveFunnel({ agent_id: agentId, name: data.name || suggestion.name, query_text: suggestion.query_text, stages: data.stages, visualization: effectiveViz });
            setSaved(true);
            onSaved();
            setTimeout(onClose, 700); // breve pausa para ver la confirmación, luego se cierra solo y queda visible en "Tus vistas guardadas"
        }
        catch (err) {
            setSaveError(err?.message || 'No se pudo guardar el bloque.');
        }
        finally {
            setSaving(false);
        }
    }
    return (<div className="metrics-funnel-modal-overlay" onClick={onClose}>
      <div className="metrics-funnel-modal" onClick={e => e.stopPropagation()}>
        <div className="metrics-funnel-modal-header">
          <div>
            <div className="metrics-funnel-block-name">{data?.name || suggestion.name}</div>
            <div className="metrics-funnel-block-query">{suggestion.query_text}</div>
          </div>
          <button className="aws-file-remove" onClick={onClose} title="Cerrar"><X size={16}/></button>
        </div>
        <div className="metrics-funnel-modal-body">
          {isLoading ? <div className="loading">Construyendo...</div>
            : error ? <div className="empty">{error?.message || 'No se pudo cargar este funnel.'}</div>
                : (<>
                <div style={{ marginBottom: 10 }}>
                  <ChartTypeToggle value={effectiveViz || 'funnel'} onChange={setVizOverride}/>
                </div>
                <InsightViz stages={data?.stages || []} visualization={effectiveViz}/>
                {noCalculable && (<div className="metrics-funnel-unavailable-list" style={{ marginTop: 10 }}>
                    <div className="metrics-funnel-unavailable-item">
                      <AlertTriangle size={13}/>
                      <span>Esta vista <strong>no se puede calcular</strong>: ninguna de sus etapas
                      corresponde a algo que este agente registre. No se puede guardar.</span>
                    </div>
                  </div>)}
                {sinDatos && (<div className="metrics-funnel-unavailable-list" style={{ marginTop: 10 }}>
                    <div className="metrics-funnel-unavailable-item">
                      <AlertTriangle size={13}/>
                      <span>Se calcula, pero <strong>no hay ni una conversación</strong> en este rango.
                      Probá con un rango más amplio; si sigue vacía, el agente no usa lo que esta vista mide.</span>
                    </div>
                  </div>)}
              </>)}
        </div>
        <div className="metrics-funnel-modal-footer">
          {!saved ? (<>
              <button className="aws-regen-btn" disabled={saving || isLoading || !data || !sirve} onClick={handleSave}
                      title={sirve ? 'Guardar esta vista en "Tus vistas guardadas"'
                                   : 'No se puede guardar una vista sin datos'}>
                {saving ? <><Loader2 size={12} className="spin"/> Guardando...</> : <><Save size={12}/> Guardar como bloque</>}
              </button>
              {saveError && <span style={{ fontSize: 12, color: 'var(--red)', marginLeft: 10 }}>{saveError}</span>}
            </>) : (<span className="metrics-suggest-saved"><CheckCircle2 size={12}/> Guardado — ya está en "Tus vistas guardadas"</span>)}
        </div>
      </div>
    </div>);
}
function toCsv(rows) {
    return rows.map(r => r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
}
function triggerDownload(csv, fileName) {
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
}
function fmtDuration(secs) {
    if (secs == null)
        return '';
    const m = Math.floor(secs / 60), s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}
// El CSV trae 2 partes: el resumen (lo que se ve en el gráfico) y, debajo,
// el detalle — una fila por conversación dentro de cada etapa. Así, si el
// embudo dice "100 llamadas", se puede ver cuáles son esas 100.
function buildFunnelCsv(stages, detail) {
    const rows = [['RESUMEN'], ['Etapa / categoría', 'Cantidad', 'Porcentaje']];
    for (const s of stages) {
        if (s.type === 'unavailable')
            continue;
        rows.push([s.label, s.count ?? '', s.percentage != null ? `${s.percentage}%` : '']);
        if (Array.isArray(s.breakdown)) {
            for (const b of s.breakdown)
                rows.push([`  ↳ ${b.label}`, b.count, '']);
        }
    }
    const detailStages = detail?.stages || [];
    if (detailStages.length > 0) {
        rows.push([], ['DETALLE POR CONVERSACIÓN'], ['Etapa / categoría', 'Fecha', 'Duración', 'Resultado', 'Estado', 'Enlace']);
        for (const s of detailStages) {
            for (const c of (s.conversations || [])) {
                rows.push([
                    s.label,
                    c.started_at ? new Date(c.started_at).toLocaleString('es', { timeZone: ANA_TZ }) : '',
                    fmtDuration(c.duration_secs),
                    c.outcome || '',
                    c.status || '',
                    `${window.location.origin}${window.location.pathname}#/conversations?id=${c.id}`,
                ]);
            }
        }
    }
    return toCsv(rows);
}
function SortableSavedFunnelCard({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        position: 'relative',
    };
    return (<div ref={setNodeRef} style={style}>
      <button {...attributes} {...listeners} className="metrics-drag-handle" title="Arrastrar para reordenar" aria-label="Arrastrar para reordenar" type="button">
        <GripVertical size={14}/>
      </button>
      {children}
    </div>);
}
function computeOwnRange(dateRange) {
    if (!dateRange || dateRange.mode !== 'own')
        return null;
    if (dateRange.preset === 'custom') {
        return dateRange.from && dateRange.to ? { from: dateRange.from, to: dateRange.to } : null;
    }
    const days = PRESETS.find(p => p.value === dateRange.preset)?.days || 30;
    const t = todayIn(ANA_TZ);
    return { from: addDays(t, -days), to: t };
}
function SavedFunnelFullCard({ funnel, from, to, onDelete }) {
    const queryClient = useQueryClient();
    const [vizOverride, setVizOverride] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [savingSettings, setSavingSettings] = useState(false);
    // Preferencias de presentación (color y rango propio) guardadas en el
    // navegador. El backend de este portal no tiene dónde persistirlas —
    // `metrics_saved_funnels` no tiene columna `date_range` y el endpoint de
    // preferencias se portó del panel, donde sí existe una tabla por usuario.
    // Ver src/lib/funnelPrefs.js. El valor del backend, si algún día llega,
    // toma precedencia sobre el local.
    const [localPrefs, setLocalPrefs] = useState(() => getFunnelPrefs(funnel.id));
    const [colorOverride, setColorOverride] = useState(undefined);
    const dateRangeDef = funnel.dateRange ?? localPrefs.dateRange ?? null;
    const ownRange = computeOwnRange(dateRangeDef);
    const effectiveFrom = ownRange?.from || from;
    const effectiveTo = ownRange?.to || to;
    // El color se aplica de inmediato a este gráfico y queda guardado: primero
    // lo elegido en esta sesión, luego lo que traiga el backend, luego lo
    // guardado en el navegador.
    const cardColor = colorOverride !== undefined
        ? colorOverride
        : (funnel.color ?? localPrefs.color ?? null);
    // El tipo de gráfico decide la matemática (embudo=acumulativo vs
    // barras/pastel=independiente) — se manda explícito en cada cálculo para
    // que cambiar el toggle recalcule de inmediato con la matemática correcta,
    // sin esperar a que termine de guardarse la preferencia de fondo (lo que
    // antes dejaba ver, por un momento, un embudo con números calculados como
    // distribución — etapas "creciendo" en vez de reducirse).
    const requestedViz = vizOverride ?? funnel.visualization ?? 'funnel';
    const { data, isLoading } = useQuery({
        queryKey: ['metrics-funnel-compute', funnel.id, effectiveFrom, effectiveTo, requestedViz],
        queryFn: () => computeFunnel(funnel.id, { from: effectiveFrom, to: effectiveTo, visualization: requestedViz }),
        refetchInterval: 30000,
    });
    const effectiveViz = data?.visualization ?? requestedViz;
    const [settingsError, setSettingsError] = useState(null);
    const [downloading, setDownloading] = useState(false);
    async function handleDownload() {
        setDownloading(true);
        try {
            // El detalle (una fila por conversación) se pide solo al descargar —
            // no vale la pena traerlo en cada refresco de 30 s de la tarjeta.
            let detail = null;
            try {
                detail = await funnelDetail(funnel.id, {
                    from: effectiveFrom, to: effectiveTo, visualization: requestedViz,
                });
            }
            catch (err) {
                console.error('[metrics] no se pudo traer el detalle; se descarga solo el resumen', err);
            }
            triggerDownload(buildFunnelCsv(data?.stages || [], detail), `${funnel.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`);
        }
        finally {
            setDownloading(false);
        }
    }
    // Guarda una preferencia de presentación de esta tarjeta.
    //
    // Orden deliberado: primero el navegador (que es lo que de verdad hace que
    // el cambio sobreviva al recargar hoy), después el backend como intento
    // best-effort. Si el backend falla NO se revierte lo que la usuaria acaba
    // de elegir ni se le muestra un error, porque la preferencia sí quedó
    // guardada; el fallo se deja en consola para diagnóstico. Solo se reporta
    // error si el navegador tampoco pudo guardar, que es el único caso en que
    // el cambio realmente se va a perder.
    async function saveSettings(payload) {
        setSavingSettings(true);
        setSettingsError(null);
        const storedLocally = setFunnelPrefs(funnel.id, {
            ...('color' in payload ? { color: payload.color } : {}),
            ...('date_range' in payload ? { dateRange: payload.date_range } : {}),
        });
        if (storedLocally)
            setLocalPrefs(getFunnelPrefs(funnel.id));
        try {
            // updateFunnelPrefs recibe UN solo objeto: el funnel_id va dentro.
            // Antes se llamaba con dos argumentos y el payload se descartaba en
            // silencio. Corregido eso, sigue fallando porque la ruta
            // /metrics/funnel-prefs no existe en el API de este portal.
            await updateFunnelPrefs({ funnel_id: funnel.id, ...payload });
            queryClient.invalidateQueries({ queryKey: ['metrics-funnels'] });
            queryClient.invalidateQueries({ queryKey: ['metrics-funnel-compute', funnel.id] });
        }
        catch (err) {
            console.warn('[metrics] el API no guardó la preferencia; queda guardada en este navegador', err);
            if (!storedLocally) {
                setSettingsError(err?.message || 'No se pudo guardar tu preferencia');
                throw err;
            }
        }
        finally {
            setSavingSettings(false);
        }
    }
    async function handleChangeViz(v) {
        setVizOverride(v); // reflejo inmediato mientras se guarda
        try {
            await saveSettings({ visualization: v });
        }
        catch {
            setVizOverride(null); // si falla, vuelve a lo que ya estaba guardado
        }
    }
    return (<div className="metrics-funnel-block metrics-saved-card">
      <div className="metrics-funnel-block-header">
        <div>
          <div className="metrics-funnel-block-name">
            {funnel.name}
            {ownRange && <span className="metrics-own-range-badge" title={`Rango propio: ${effectiveFrom} a ${effectiveTo}`}><Calendar size={11} style={{ verticalAlign: '-1px', marginRight: 4 }}/>{PRESETS.find(p => p.value === dateRangeDef?.preset)?.label || 'Personalizado'}</span>}
          </div>
          <div className="metrics-funnel-block-query">{funnel.query_text}</div>
        </div>
        <div className="metrics-funnel-block-actions">
          <button className="aws-file-remove" onClick={handleDownload} title="Descargar datos y detalle por conversación (CSV)" aria-label="Descargar datos (CSV)" disabled={!data?.stages?.length || downloading}>
            {downloading ? <Loader2 size={13} className="spin"/> : <Download size={13}/>}
          </button>
          <button className="aws-file-remove" onClick={() => setMenuOpen(o => !o)} title="Más opciones" aria-label="Más opciones"><MoreHorizontal size={15}/></button>
          <button className="aws-file-remove" onClick={onDelete} title="Eliminar bloque" aria-label="Eliminar bloque">
            <X size={13}/>
          </button>
          {menuOpen && (<FunnelOptionsMenu color={cardColor} dateRange={dateRangeDef} saving={savingSettings} error={settingsError} onChangeColor={(c) => { setColorOverride(c); saveSettings({ color: c }).catch(() => setColorOverride(undefined)); }} onChangeDateRange={(dr) => saveSettings({ date_range: dr }).catch(() => { })} onClose={() => setMenuOpen(false)}/>)}
        </div>
      </div>
      {isLoading ? <div className="loading">Calculando...</div> : (<>
          <div style={{ marginBottom: 10 }}>
            <ChartTypeToggle value={effectiveViz || 'funnel'} onChange={handleChangeViz}/>
          </div>
          <InsightViz stages={data?.stages || []} visualization={effectiveViz} color={cardColor}/>
        </>)}
    </div>);
}
function FunnelOptionsMenu({ color, dateRange, saving, error, onChangeColor, onChangeDateRange, onClose }) {
    const [ownMode, setOwnMode] = useState(dateRange?.mode === 'own');
    const [preset, setPreset] = useState(dateRange?.preset || 'month');
    const [customFrom, setCustomFrom] = useState(dateRange?.from || '');
    const [customTo, setCustomTo] = useState(dateRange?.to || '');
    function applyDateRange() {
        if (!ownMode) {
            onChangeDateRange(null);
            return;
        }
        if (preset === 'custom') {
            if (!customFrom || !customTo)
                return;
            onChangeDateRange({ mode: 'own', preset: 'custom', from: customFrom, to: customTo });
        }
        else {
            onChangeDateRange({ mode: 'own', preset });
        }
    }
    return (<div className="metrics-options-menu" onMouseLeave={onClose}>
      {error && <div className="metrics-options-error">{error}</div>}
      <div className="metrics-options-section">
        <div className="metrics-options-section-title">Color</div>
        <div className="metrics-color-swatches">
          <button className={`metrics-color-swatch metrics-color-swatch--default ${!color ? 'metrics-color-swatch--active' : ''}`} title="Por defecto" onClick={() => onChangeColor(null)}>—</button>
          {CARD_COLOR_PALETTE.map(c => (<button key={c.value} className={`metrics-color-swatch ${color === c.value ? 'metrics-color-swatch--active' : ''}`} style={{ background: c.value }} title={c.label} onClick={() => onChangeColor(c.value)}/>))}
        </div>
      </div>

      <div className="metrics-options-section">
        <div className="metrics-options-section-title">Rango de fecha</div>
        <div className="metrics-options-toggle-row">
          <button className={`filter-tab ${!ownMode ? 'filter-tab--active' : ''}`} onClick={() => { setOwnMode(false); onChangeDateRange(null); }} title="Usar el rango de fechas de la página">
            De la página
          </button>
          <button className={`filter-tab ${ownMode ? 'filter-tab--active' : ''}`} onClick={() => setOwnMode(true)}>
            Rango propio
          </button>
        </div>
        {ownMode && (<div style={{ marginTop: 8 }}>
            <div className="metrics-options-toggle-row metrics-options-preset-row">
              {PRESETS.map(p => (<button key={p.value} className={`filter-tab ${preset === p.value ? 'filter-tab--active' : ''}`} onClick={() => setPreset(p.value)}>{p.label}</button>))}
            </div>
            {preset === 'custom' && (<div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Desde</span>
                  <input type="date" className="aws-input" style={{ height: 30, fontSize: 11, width: '100%', boxSizing: 'border-box' }} value={customFrom} onChange={e => setCustomFrom(e.target.value)}/>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Hasta</span>
                  <input type="date" className="aws-input" style={{ height: 30, fontSize: 11, width: '100%', boxSizing: 'border-box' }} value={customTo} onChange={e => setCustomTo(e.target.value)}/>
                </label>
              </div>)}
            <button className="btn btn-primary" style={{ marginTop: 10, width: '100%', height: 30, fontSize: 12, padding: '0', display: 'flex', alignItems: 'center', justifyContent: 'center' }} disabled={saving} onClick={applyDateRange}>
              {saving ? 'Guardando...' : 'Aplicar rango'}
            </button>
          </div>)}
      </div>
    </div>);
}

// ============================================================================
// ── LEGACY — sistema original de este portal (Antonio y otros agentes) ─────
// ============================================================================

// ── Helpers ───────────────────────────────────────────────────────────────────

function legacyFmtDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function defaultFrom(period) {
  const d = new Date()
  if (period === 'monthly') { d.setMonth(d.getMonth() - 6); return d.toISOString().slice(0, 7) }
  d.setDate(d.getDate() - 6) // últimos 7 días incluyendo hoy
  return d.toISOString().slice(0, 10)
}

// Presets rápidos para daily
const LEGACY_PRESETS = [
  { label: 'Hoy',       days: 0  },
  { label: '7 días',    days: 6  },
  { label: '30 días',   days: 29 },
]

function defaultTo(period) {
  const d = new Date()
  return period === 'monthly' ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10)
}

// ── Grupos de métricas ─────────────────────────────────────────────────────────

const DEFAULT_GROUPS = [
  {
    label: 'Citas',
    metrics: [
      { key: 'confirmed',   label: 'Confirmadas',    color: '#16a34a' },
      { key: 'cancelled',   label: 'Canceladas',     color: '#dc2626' },
      { key: 'rescheduled', label: 'Reagendadas',    color: '#d97706' },
    ],
  },
  {
    label: 'Sin contestar',
    metrics: [
      { key: 'voicemail',   label: 'Buzón de voz',    color: '#9ca3af' },
      { key: 'no_answer',   label: 'Sin respuesta',   color: '#6b7280' },
      { key: 'no_response', label: 'Sin interacción', color: '#d1d5db' },
    ],
  },
  {
    label: 'Otros',
    metrics: [
      { key: 'transferred',              label: 'Transferidas',      color: '#2563eb' },
      { key: 'wrong_number',             label: 'N° equivocado',     color: '#7c3aed' },
      { key: 'hung_up',                  label: 'Colgaron',          color: '#f59e0b' },
      { key: 'failed',                   label: 'Fallidas',          color: '#ef4444' },
      { key: 'third_party_msg_delivered',label: 'Msg. entregado',    color: '#059669' },
      { key: 'third_party_msg_declined', label: 'Msg. declinado',    color: '#6b7280' },
    ],
  },
]

// ── Componentes ───────────────────────────────────────────────────────────────

function KPICard({ label, value }) {
  return (
    <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className="text-xl font-semibold text-gray-900">{value ?? '—'}</p>
    </div>
  )
}

function DateInput({ label, value, onChange, type = 'date' }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-gray-400">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-sm border border-gray-200 rounded-md px-2 py-1.5 text-gray-700 focus:outline-none focus:ring-1 focus:ring-gray-300"
      />
    </div>
  )
}

// ── Metrics ───────────────────────────────────────────────────────────────────

function LegacyMetrics() {
  const [rows,          setRows]          = useState([])
  const { selectedAgent } = useAgent()
  const AGENT_ID = selectedAgent.id
  const [summary,       setSummary]       = useState(null)
  const [uniqueSummary, setUniqueSummary] = useState(null)
  const [uniqueTotal,   setUniqueTotal]   = useState(null)
  const [uniqueOnly,    setUniqueOnly]    = useState(false)
  const [config,        setConfig]        = useState(null)
  const [agent,         setAgent]         = useState(null)
  const [period,        setPeriod]        = useState('daily')
  const [from,          setFrom]          = useState(() => defaultFrom('daily'))
  const [to,            setTo]            = useState(() => defaultTo('daily'))
  const [loading,       setLoading]       = useState(true)

  // Reset fechas al cambiar período
  function handlePeriodChange(p) {
    setPeriod(p)
    setFrom(defaultFrom(p))
    setTo(defaultTo(p))
  }

  const fetchData = () => {
    setLoading(true)
    getMetrics({ agent_id: AGENT_ID, period, from, to })
      .then(res => {
        setRows(res.metrics || [])
        setSummary(res.summary)
        setUniqueSummary(res.unique_summary || null)
        setUniqueTotal(res.unique_total || null)
        setConfig(res.metrics_config)
        setAgent(res.agent)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [period, from, to])

  const groups       = config?.groups || DEFAULT_GROUPS
  const activeSummary = (uniqueOnly && uniqueSummary) ? uniqueSummary : summary
  const total        = uniqueOnly && uniqueTotal ? uniqueTotal : (activeSummary?.total_calls || 1)
  const dateKey = period === 'daily' ? 'date' : 'year_month'

  // Chart data — ordenado cronológico
  const chartRows = [...rows].sort((a, b) => a[dateKey] > b[dateKey] ? 1 : -1)

  // Colores para el line chart
  const chartLines = [
    { key: 'confirmed',   label: 'Confirmadas', color: '#16a34a' },
    { key: 'cancelled',   label: 'Canceladas',  color: '#dc2626' },
    { key: 'rescheduled', label: 'Reagendadas', color: '#d97706' },
    { key: 'voicemail',   label: 'Buzón',       color: '#9ca3af' },
    { key: 'no_answer',   label: 'Sin resp.',   color: '#6b7280' },
  ]

  return (
    <div className="p-4 sm:p-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Métricas</h1>
          {agent && <p className="text-sm text-gray-400 mt-0.5">{agent.name} — {agent.client}</p>}
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-end gap-3">
          {/* Checkbox únicos */}
          <label className="flex items-center gap-1.5 cursor-pointer select-none mb-1"
            title="Muestra solo la última llamada por número de teléfono único">
            <input
              type="checkbox"
              checked={uniqueOnly}
              onChange={e => setUniqueOnly(e.target.checked)}
              className="w-3.5 h-3.5 cursor-pointer accent-blue-600"
            />
            <span className={`text-xs font-medium ${uniqueOnly ? 'text-blue-600' : 'text-gray-400'}`}>
              Números únicos
            </span>
            {uniqueOnly && uniqueTotal != null && (
              <span className="text-xs text-gray-400">({uniqueTotal})</span>
            )}
          </label>
          {/* Presets rápidos — solo en daily */}
          {period === 'daily' && (
            <div className="flex items-center gap-1 mr-2">
              {LEGACY_PRESETS.map(p => {
                const pFrom = (() => { const d = new Date(); d.setDate(d.getDate() - p.days); return d.toISOString().slice(0,10) })()
                const pTo   = new Date().toISOString().slice(0,10)
                const active = from === pFrom && to === pTo
                return (
                  <button
                    key={p.label}
                    onClick={() => { setFrom(pFrom); setTo(pTo) }}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${active ? 'bg-gray-900 text-white border-gray-900' : 'text-gray-500 border-gray-200 hover:border-gray-400'}`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          )}

          {/* Period toggle */}
          <div className="flex rounded-md border border-gray-200 overflow-hidden">
            {['daily', 'monthly'].map(p => (
              <button
                key={p}
                onClick={() => handlePeriodChange(p)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${period === p ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                {p === 'daily' ? 'Diario' : 'Mensual'}
              </button>
            ))}
          </div>

          {/* Date filters */}
          <DateInput
            label="Desde"
            value={from}
            onChange={setFrom}
            type={period === 'monthly' ? 'month' : 'date'}
          />
          <DateInput
            label="Hasta"
            value={to}
            onChange={setTo}
            type={period === 'monthly' ? 'month' : 'date'}
          />

          <button
            onClick={fetchData}
            className="px-3 py-1.5 text-xs font-medium bg-gray-900 text-white rounded-md hover:bg-gray-700 transition-colors"
          >
            Aplicar
          </button>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Cargando métricas…" />
      ) : !summary ? (
        <p className="text-sm text-gray-400">Sin datos para el período seleccionado.</p>
      ) : (
        <>
          {/* KPIs resumen del período */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
            <KPICard label={uniqueOnly ? 'Números únicos' : 'Total llamadas'} value={total} />
            <KPICard label="Tasa de contacto"  value={`${activeSummary?.answer_rate_pct ?? 0}%`} />
            <KPICard label="Resueltas por IA"  value={`${activeSummary?.resolved_by_ai_pct ?? 0}%`} />
            <KPICard label="Duración promedio" value={legacyFmtDuration(activeSummary?.avg_duration_secs)} />
          </div>

          {/* Line chart — evolución outcomes */}
          {chartRows.length > 1 && (
            <div className="bg-white rounded-lg border border-gray-100 p-4 mb-4">
              <p className="text-xs font-medium text-gray-500 mb-3">Evolución de outcomes</p>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={chartRows}>
                  <XAxis dataKey={dateKey} tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                  <Tooltip contentStyle={{ fontSize: 11, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {chartLines.map(l => (
                    <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={1.5} dot={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Volumen total */}
          {chartRows.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-100 p-4 mb-4">
              <p className="text-xs font-medium text-gray-500 mb-3">Volumen total de llamadas</p>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={chartRows} barSize={10}>
                  <XAxis dataKey={dateKey} tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                  <Tooltip contentStyle={{ fontSize: 11, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }} cursor={{ fill: '#f9fafb' }} />
                  <Bar dataKey="total_calls" name="Llamadas" fill="#111827" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Grupos de outcomes */}
          {groups.map(group => (
            <div key={group.label} className="bg-white border border-gray-100 rounded-lg p-4 mb-3">
              <p className="text-xs font-medium text-gray-400 mb-3 uppercase tracking-wide">{group.label}</p>
              <div className="space-y-2.5">
                {group.metrics.map(({ key, label, color }) => {
                  const val = activeSummary?.[key] || 0
                  const pct = Math.round((val / total) * 100)
                  const pctKey = `${key}_pct`
                  const pctVal = activeSummary?.[pctKey] != null ? activeSummary[pctKey] : pct
                  return (
                    <div key={key} className="flex items-center gap-3">
                      <span className="w-36 text-sm text-gray-700 truncate">{label}</span>
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pctVal, 100)}%`, background: color }} />
                      </div>
                      <span className="w-8 text-right text-sm font-medium text-gray-900">{val}</span>
                      <span className="w-10 text-right text-xs text-gray-400">{pctVal}%</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          {/* Tabla de detalle */}
          <div className="bg-white border border-gray-100 rounded-lg overflow-hidden mt-4">
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Detalle por {period === 'daily' ? 'día' : 'mes'}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-4 py-2.5 text-gray-400 font-medium">{period === 'daily' ? 'Fecha' : 'Mes'}</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Total</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Confirm.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Cancel.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Reagend.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Transfer.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Buzón</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Sin resp.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Sin inter.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">N° eq.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Colg.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Fallid.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Msg ✓</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Msg ✗</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows]
                    .sort((a, b) => a[dateKey] < b[dateKey] ? 1 : -1)
                    .map((row, i) => (
                    <tr key={i} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-2.5 text-gray-700 font-medium">{row[dateKey]}</td>
                      <td className="px-3 py-2.5 text-right text-gray-900 font-medium">{row.total_calls}</td>
                      <td className="px-3 py-2.5 text-right text-green-700">{row.confirmed || 0}</td>
                      <td className="px-3 py-2.5 text-right text-red-600">{row.cancelled || 0}</td>
                      <td className="px-3 py-2.5 text-right text-amber-600">{row.rescheduled || 0}</td>
                      <td className="px-3 py-2.5 text-right text-blue-600">{row.transferred || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.voicemail || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.no_answer || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-400">{row.no_response || 0}</td>
                      <td className="px-3 py-2.5 text-right text-purple-600">{row.wrong_number || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.hung_up || 0}</td>
                      <td className="px-3 py-2.5 text-right text-red-500">{row.failed || 0}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-600">{row.third_party_msg_delivered || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-400">{row.third_party_msg_declined || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
