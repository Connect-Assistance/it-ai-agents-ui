import { getSTC } from './stc.js'
import { auth } from './firebase.js'
// VITE_API_BASE_URL debe estar configurada en las variables de build (GitHub Actions).
// Sin ella el panel no hace peticiones — la URL interna de Azure nunca va en el bundle.
const BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
// TRANSICIÓN: la key antigua se sigue enviando solo como respaldo mientras el backend
// está en AUTH_MODE=transition. Fase 2: borrar esta línea y el secret VITE_PANEL_API_KEY.
const PANEL_API_KEY = import.meta.env.VITE_PANEL_API_KEY || ''

// Credenciales de cada petición: el ID token de Firebase del usuario (lo valida el backend).
// getIdToken() lo renueva solo cuando está por vencer.
export async function authHeaders() {
  const token = await auth.currentUser?.getIdToken().catch(() => null)
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(PANEL_API_KEY ? { 'x-api-key': PANEL_API_KEY } : {}),
  }
}

async function fetchAPI(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
      ...(options.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    const e = new Error(err.error || `HTTP ${res.status}`)
    e.status = res.status
    throw e
  }
  return res.json()
}

export function getConversations(params = {}) {
  // Si no viene, se añade aquí desde el store global para que todas las
  // llamadas sin configuración explícita respeten el umbral del usuario.
  const merged = { min_duration: getSTC(), ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(merged).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/conversations${qs ? '?' + qs : ''}`)
}

// Marca/desmarca una conversación como llamada de prueba (se excluye de todas las métricas).
export function setTestCall(id, isTest) {
  return fetchAPI(`/conversations/${id}/test`, { method: 'PATCH', body: JSON.stringify({ is_test: isTest }) })
}

export function getConversationDetail(conversationId) {
  return fetchAPI(`/conversations/${conversationId}`)
}

export function getConversationAudioUrl(conversationId) {
  return `${BASE_URL}/conversations/${conversationId}/audio`
}

// La etiqueta <audio> no puede enviar headers de autenticación: se descarga con fetch y se
// entrega como object URL. Quien lo use debe llamar URL.revokeObjectURL al terminar.
export async function fetchConversationAudioBlobUrl(conversationId, signal) {
  const res = await fetch(getConversationAudioUrl(conversationId), {
    headers: await authHeaders(),
    signal,
  })
  if (!res.ok) throw new Error(`Audio ${res.status}`)
  return URL.createObjectURL(await res.blob())
}

export function getMetrics(params = {}) {
  params = { min_duration: getSTC(), ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/metrics${qs ? '?' + qs : ''}`)
}

export function triggerCall(body) {
  return fetchAPI('/trigger-call', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function getElevenLabsUsage() {
  return fetchAPI('/elevenlabs-usage')
}

export function getRTA() {
  return fetchAPI('/rta')
}

export function aiChat(body) {
  return fetchAPI('/ai-chat', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

// ── Métricas/funnels estilo CPA (agentbox), portado para Ana ────────────────

// Métricas/funnels v2 son exclusivos de Ana: siempre se piden en su zona horaria.
const ANA_TZ = 'America/Puerto_Rico'

export function getMetricsV2(params = {}) {
  params = { min_duration: getSTC(), ...params }
  params = { tz: ANA_TZ, ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/metrics/v2${qs ? '?' + qs : ''}`)
}

// Dashboard de llamadas entrantes (Ana) — todo calculado en vivo, en hora de Puerto Rico.
export function getInboundDashboard(params = {}) {
  params = { min_duration: getSTC(), ...params }
  params = { tz: ANA_TZ, ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/metrics/inbound${qs ? '?' + qs : ''}`)
}

// Monitor en tiempo real de llamadas entrantes (Ana): su propio agente y workspace de ElevenLabs.
export function getInboundRTA(params = {}) {
  params = { min_duration: getSTC(), ...params }
  params = { tz: ANA_TZ, ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/rta/inbound${qs ? '?' + qs : ''}`)
}

// Actualiza el panel desde ElevenLabs: trae las llamadas que ElevenLabs tiene y el panel no (solo Ana/Karla).
// Devuelve { loaded, failed, remaining }; repetir mientras remaining > 0.
export function syncConversations(agentId) {
  return fetchAPI(`/agents/${agentId}/sync-conversations`, { method: 'POST' })
}

export function listFunnels(agentId) {
  return fetchAPI(`/metrics/funnels?agent_id=${agentId}`)
}

export function saveFunnel(body) {
  return fetchAPI('/metrics/funnels', { method: 'POST', body: JSON.stringify(body) })
}

export function deleteFunnel(id) {
  return fetchAPI(`/metrics/funnels/${id}`, { method: 'DELETE' })
}

export function reorderFunnels(agentId, orderedIds) {
  return fetchAPI('/metrics/funnels-reorder', {
    method: 'PATCH',
    body: JSON.stringify({ agent_id: agentId, ordered_ids: orderedIds }),
  })
}

export function suggestFunnels(agentId) {
  return fetchAPI('/metrics/funnel/suggest', { method: 'POST', body: JSON.stringify({ agent_id: agentId }) })
}

export function buildFunnel(body) {
  return fetchAPI('/metrics/funnel/build', { method: 'POST', body: JSON.stringify({ tz: ANA_TZ, min_duration: getSTC(), ...body }) })
}

export function buildFixedFunnel(body) {
  return fetchAPI('/metrics/funnel/fixed', { method: 'POST', body: JSON.stringify({ tz: ANA_TZ, min_duration: getSTC(), ...body }) })
}

export function computeFunnel(id, params = {}) {
  params = { tz: ANA_TZ, ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/metrics/funnels/${id}/compute${qs ? '?' + qs : ''}`)
}

export function funnelDetail(id, params = {}) {
  params = { tz: ANA_TZ, ...params }
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/metrics/funnels/${id}/detail${qs ? '?' + qs : ''}`)
}

export function updateFunnelPrefs(body) {
  return fetchAPI('/metrics/funnel-prefs', { method: 'PATCH', body: JSON.stringify(body) })
}

// ── Insights de IA (Ana) ─────────────────────────────────────────────────────
export function listInsights(agentId, params = {}) {
  const qs = new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))).toString()
  return fetchAPI(`/agents/${agentId}/insights${qs ? '?' + qs : ''}`)
}
export function updateInsight(id, body) {
  return fetchAPI(`/insights/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
}
export function runInsightsNow(agentId, hours = 12) {
  return fetchAPI(`/agents/${agentId}/insights/run`, { method: 'POST', body: JSON.stringify({ hours }) })
}

export function getHeliosServiceStatus(serviceNumber) {
  return fetchAPI(`/helios-service-status?service_number=${encodeURIComponent(serviceNumber)}`)
}

// ── Crear agente ─────────────────────────────────────────────────────────────
export function getCatalogVoices() {
  return fetchAPI('/catalog/voices')
}
export function getCatalogLLMs() {
  return fetchAPI('/catalog/llms')
}
export function generatePrompt(body) {
  return fetchAPI('/prompt-templates/generate', { method: 'POST', body: JSON.stringify(body) })
}
export function createAgent(body) {
  return fetchAPI('/agents', { method: 'POST', body: JSON.stringify(body) })
}

// ── Auditoría de Agentes ─────────────────────────────────────────────────────
export function getAudits(agentId, params = {}) {
  const qs = new URLSearchParams(Object.fromEntries(Object.entries({ agent_id: agentId, ...params }).filter(([, v]) => v != null && v !== ''))).toString()
  return fetchAPI(`/audits${qs ? '?' + qs : ''}`)
}
export function createAudit(body) {
  return fetchAPI('/audits', { method: 'POST', body: JSON.stringify(body) })
}
export function updateAudit(id, body) {
  return fetchAPI(`/audits/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
}
export function deleteAudit(id) {
  return fetchAPI(`/audits/${id}`, { method: 'DELETE' })
}
export function queryAuditsAI(agentId, prompt, params = {}) {
  return fetchAPI('/audits/query', { method: 'POST', body: JSON.stringify({ agent_id: agentId, prompt, ...params }) })
}
// Dispara la evaluación automática (LLM) de una conversación individual.
// El backend obtiene el transcript de ElevenLabs, llama al LLM con la rúbrica
// y persiste los scores en la tabla `audits` de Supabase.
export function triggerAuditEvaluation(conversationId, agentId) {
  return fetchAPI('/audits/evaluate', { method: 'POST', body: JSON.stringify({ conversation_id: conversationId, agent_id: agentId }) })
}
