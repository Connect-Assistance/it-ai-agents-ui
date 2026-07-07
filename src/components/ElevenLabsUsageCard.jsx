import { useEffect, useState } from 'react'
import { getElevenLabsUsage } from '../lib/api'

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`
  return String(n)
}

const STATUS = {
  green:  { bar: '#16a34a', label: 'Normal',   text: '#15803d' },
  yellow: { bar: '#d97706', label: 'Moderado', text: '#b45309' },
  red:    { bar: '#dc2626', label: 'Crítico',  text: '#b91c1c' },
}

const PRODUCT_LABEL = {
  conversational_ai: 'Conversational AI',
  text_to_speech:    'Text to Speech',
  speech_to_text:    'Speech to Text',
  dubbing:           'Dubbing',
  sound_effects:     'Sound Effects',
  voice_changer:     'Voice Changer',
}

// ── Sub-componentes ───────────────────────────────────────────────────────────

function UsageBar({ percent, status }) {
  const cfg = STATUS[status] || STATUS.green
  const capped = Math.min(percent, 100)
  return (
    <div className="mt-3">
      <div className="flex justify-between text-xs text-gray-400 mb-1">
        <span>Uso del ciclo</span>
        <span style={{ color: cfg.text }} className="font-semibold">{percent}%</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full overflow-hidden" style={{ height: 8 }}>
        <div
          style={{ width: `${capped}%`, background: cfg.bar, height: 8, borderRadius: 9999, transition: 'width 0.5s' }}
        />
      </div>
    </div>
  )
}

function ProductBreakdown({ usageByProduct }) {
  if (!usageByProduct?.breakdown) return null

  const totals = {}
  for (const [product, series] of Object.entries(usageByProduct.breakdown)) {
    totals[product] = (series || []).reduce((acc, v) => acc + (v ?? 0), 0)
  }

  const entries = Object.entries(totals)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])

  if (!entries.length) return null

  return (
    <div className="mt-4 pt-4 border-t border-gray-100">
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">
        Últimos 30 días — por producto
      </p>
      <div className="space-y-1.5">
        {entries.map(([product, total]) => (
          <div key={product} className="flex justify-between text-xs">
            <span className="text-gray-500">{PRODUCT_LABEL[product] || product}</span>
            <span className="font-medium text-gray-800">{fmt(total)} créditos</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Card principal ────────────────────────────────────────────────────────────

export default function ElevenLabsUsageCard() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  const load = () => {
    getElevenLabsUsage()
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    const interval = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-100 px-5 py-4 animate-pulse">
        <div className="h-3 bg-gray-100 rounded w-1/3 mb-3" />
        <div className="h-7 bg-gray-100 rounded w-2/3 mb-3" />
        <div className="h-2 bg-gray-100 rounded-full" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-lg border border-gray-100 px-5 py-4">
        <p className="text-xs text-gray-400 mb-1">ElevenLabs</p>
        <p className="text-sm text-red-500">No se pudo cargar el uso.</p>
      </div>
    )
  }

  const { subscription: sub, usage_by_product, fetched_at } = data
  const cfg = STATUS[sub.usage_status] || STATUS.green

  const resetDate = sub.reset_unix
    ? new Date(sub.reset_unix * 1000).toLocaleDateString('es', { day: 'numeric', month: 'short' })
    : null

  return (
    <div className="bg-white rounded-lg border border-gray-100 px-5 py-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <p className="text-xs text-gray-400">ElevenLabs</p>
          <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-400 capitalize">
            {sub.tier}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: cfg.bar }} />
          <span className="text-xs font-medium" style={{ color: cfg.text }}>
            {sub.in_overage ? 'En overage' : cfg.label}
          </span>
        </div>
      </div>

      {/* Número principal */}
      <p className="text-2xl font-semibold text-gray-900">
        {fmt(sub.character_count)}
        <span className="text-sm font-normal text-gray-400 ml-1">
          / {fmt(sub.character_limit)} créditos
        </span>
      </p>

      {/* Barra */}
      <UsageBar percent={sub.usage_percent} status={sub.usage_status} />

      {/* Reset */}
      {resetDate && (
        <p className="text-xs text-gray-400 mt-2">
          Reset{sub.days_until_reset != null ? ` en ${sub.days_until_reset}d` : ''} · {resetDate}
        </p>
      )}

      {/* Desglose por producto */}
      <ProductBreakdown usageByProduct={usage_by_product} />

      {/* Timestamp */}
      {fetched_at && (
        <p className="text-xs text-gray-300 mt-3 text-right">
          {new Date(fetched_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  )
}
