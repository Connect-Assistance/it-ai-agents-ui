const BASE_URL = import.meta.env.VITE_API_BASE_URL ||
  'https://connect-ai-interaction-agent-api.azurewebsites.net/api'

async function fetchAPI(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }
  return res.json()
}

export function getConversations(params = {}) {
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchAPI(`/conversations${qs ? '?' + qs : ''}`)
}

export function getConversationDetail(conversationId) {
  return fetchAPI(`/conversations/${conversationId}`)
}

export function getConversationAudioUrl(conversationId) {
  return `${BASE_URL}/conversations/${conversationId}/audio`
}

export function getMetrics(params = {}) {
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
