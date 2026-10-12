// Preferencias de presentación de cada tarjeta de funnel (color y rango propio).
//
// Por qué viven aquí y no solo en el backend:
// la tabla `metrics_saved_funnels` de este portal tiene columna `color` pero NO
// tiene `date_range`, y el endpoint `PATCH /metrics/funnel-prefs` se portó del
// panel de agentes, donde las preferencias son POR USUARIO y existe la tabla
// `metrics_funnel_user_prefs`. En este portal esa tabla no existe, así que la
// llamada nunca persistía nada: el color se veía al instante y se perdía al
// recargar (en la base quedaba `color = NULL`).
//
// Estas funciones guardan la preferencia en el navegador para que el cambio
// sobreviva al recargar, y el guardado al backend se sigue intentando aparte
// como best-effort: el día que el endpoint exista del lado del API, el valor
// de la base toma precedencia en la carga y esto queda como respaldo.
//
// Todo va envuelto en try/catch: en ventana privada, con el almacenamiento
// bloqueado o con datos del sitio borrados, el acceso puede lanzar excepción.

const KEY = 'ana:metrics:funnel-prefs:v1';

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Preferencias guardadas para un funnel. Devuelve {} si no hay o si falla la lectura. */
export function getFunnelPrefs(funnelId) {
  if (!funnelId) return {};
  const all = readAll();
  const p = all[funnelId];
  return p && typeof p === 'object' ? p : {};
}

/**
 * Mezcla `patch` en las preferencias del funnel y las guarda.
 * Devuelve true si quedó escrito; false si el navegador no lo permitió
 * (el llamador decide si eso amerita mostrar error).
 */
export function setFunnelPrefs(funnelId, patch) {
  if (!funnelId) return false;
  try {
    const all = readAll();
    const next = { ...(all[funnelId] || {}), ...patch };
    // null/undefined significan "volver al valor por defecto": se quitan en
    // lugar de guardarse, para que no tapen un valor que venga del backend.
    for (const k of Object.keys(next)) {
      if (next[k] == null) delete next[k];
    }
    if (Object.keys(next).length === 0) delete all[funnelId];
    else all[funnelId] = next;
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch (err) {
    console.warn('[metrics] no se pudo guardar la preferencia en el navegador', err);
    return false;
  }
}
