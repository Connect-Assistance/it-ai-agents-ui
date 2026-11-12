import { useAgent } from '../hooks/useAgent'
import { useEffect, useState, useRef } from 'react'
import { getMetrics, getElevenLabsUsage, getConversations, aiChat } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import AnaDashboard from './AnaDashboard'
import { PageLoader } from '../components/Spinner'
import SectionLoader from '../components/SectionLoader'
import CostsSection from '../components/CostsSection'
import { useSTC } from '../lib/stc.js'
import STCSelector from '../components/STCSelector'
import { todayIn } from '../lib/tz.js'

// "Hoy" en hora de Puerto Rico, que es donde operan los tres agentes del panel.
// Antes esto era `new Date().toISOString().slice(0,10)`, o sea el día en UTC: a
// partir de las 6 p. m. de Costa Rica (8 p. m. en Puerto Rico) UTC ya estaba en
// el día siguiente, el dashboard pedía métricas de un día que no existe y se
// quedaba en cero. El dashboard entrante ya usaba todayIn(); este se quedó sin
// migrar cuando se separaron los dos.
const PANEL_TZ = 'America/Puerto_Rico'
function today() { return todayIn(PANEL_TZ) }
function fmtDur(s) {
  if (s == null) return '—'
  const m = Math.floor(s/60), ss = Math.round(s%60)
  return m > 0 ? `${m}m ${ss}s` : `${ss}s`
}
function pct(n, t) { return t ? Math.round((n/t)*100) : 0 }
function f1(n) { return n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1) }

// ── Card ──────────────────────────────────────────────────────────────────────
function Card({ children, style, tooltip }) {
  const [showTip, setShowTip] = useState(false)
  return (
    <div style={{
      background: 'var(--surface-2)',
      border: 'none',
      borderRadius: 10,
      padding: '14px 16px',
      boxShadow: '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)',
      position: 'relative',
      ...style
    }}>
      {tooltip && (
        <button
          onClick={() => setShowTip(t => !t)}
          onBlur={() => setShowTip(false)}
          style={{ position:'absolute', top:10, right:12, background:'none', border:'none', cursor:'pointer', padding:0, fontSize:13, color:'var(--text-muted)', lineHeight:1, opacity:0.45, zIndex:10 }}
          aria-label="Info"
        >ⓘ</button>
      )}
      {showTip && tooltip && (
        <div style={{
          position:'absolute', top:30, right:8, zIndex:300,
          background:'rgba(0,0,0,0.82)', color:'#fff', fontSize:10, lineHeight:1.45,
          padding:'7px 10px', borderRadius:7, maxWidth:220,
          boxShadow:'0 4px 16px rgba(0,0,0,0.18)',
        }}>{tooltip}</div>
      )}
      {children}
    </div>
  )
}

function CardTitle({ children }) {
  return (
    <p style={{
      fontSize: 12, fontWeight: 600, color: 'var(--text-primary)',
      marginBottom: 10, letterSpacing: '-0.01em'
    }}>{children}</p>
  )
}

function StatCard({ label, value, sub, color, tooltip }) {
  const [showTip, setShowTip] = useState(false)
  return (
    <div style={{
      background: 'var(--surface-2)',
      border: 'none',
      borderRadius: 10,
      padding: '13px 14px',
      boxShadow: '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)',
      position: 'relative',
    }}>
      {tooltip && (
        <button
          onClick={() => setShowTip(t => !t)}
          onBlur={() => setShowTip(false)}
          style={{ position:'absolute', top:8, right:10, background:'none', border:'none', cursor:'pointer', padding:0, fontSize:13, color:'var(--text-muted)', lineHeight:1, opacity:0.45 }}
          aria-label="Info"
        >ⓘ</button>
      )}
      {showTip && tooltip && (
        <div style={{
          position:'absolute', top:28, right:6, zIndex:300,
          background:'rgba(0,0,0,0.82)', color:'#fff', fontSize:10, lineHeight:1.45,
          padding:'7px 10px', borderRadius:7, maxWidth:200,
          boxShadow:'0 4px 16px rgba(0,0,0,0.18)',
        }}>{tooltip}</div>
      )}
      <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 5 }}>{label}</p>
      <p style={{ fontSize: 22, fontWeight: 500, lineHeight: 1, color: color || 'var(--text-primary)' }}>{value ?? '—'}</p>
      {sub && <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</p>}
    </div>
  )
}

function ContestadasCard({ value, sub, color, s, total, tooltip }) {
  const [open, setOpen] = useState(false)
  const [showTip, setShowTip] = useState(false)

  const rows = [
    { label: '↳ Confirmadas',     value: s.confirmed||0,   color: '#16a34a' },
    { label: '↳ Canceladas',      value: s.cancelled||0,   color: '#dc2626' },
    { label: '↳ Reagendadas',     value: s.rescheduled||0, color: '#d97706' },
    { label: '↳ Sin interacción', value: s.no_response||0, color: '#9ca3af' },
  ]

  return (
    <div style={{ position: 'relative' }}>
      {/* Card */}
      <div style={{
        background: 'var(--surface-2)', border: 'none', borderRadius: 10,
        padding: '13px 14px', boxShadow: '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)',
      }}>
        {tooltip && (
          <button
            onClick={() => setShowTip(t => !t)}
            onBlur={() => setShowTip(false)}
            style={{ position:'absolute', top:8, right:10, background:'none', border:'none', cursor:'pointer', padding:0, fontSize:13, color:'var(--text-muted)', lineHeight:1, opacity:0.45, zIndex:10 }}
            aria-label="Info"
          >ⓘ</button>
        )}
        {showTip && tooltip && (
          <div style={{
            position:'absolute', top:28, right:6, zIndex:300,
            background:'rgba(0,0,0,0.82)', color:'#fff', fontSize:10, lineHeight:1.45,
            padding:'7px 10px', borderRadius:7, maxWidth:200,
            boxShadow:'0 4px 16px rgba(0,0,0,0.18)',
          }}>{tooltip}</div>
        )}
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 5 }}>Contestadas</p>
        <p style={{ fontSize: 22, fontWeight: 500, lineHeight: 1, color: color || 'var(--text-primary)' }}>{value ?? '—'}</p>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginTop: 4 }}>
          {sub && <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{sub}</p>}
          <button
            onClick={() => setOpen(o => !o)}
            style={{ background:'none', border:'none', cursor:'pointer', padding:0, fontSize:10, color:'var(--text-accent)', fontWeight:500, textDecoration:'underline', textDecorationStyle:'dotted' }}
          >
            {open ? 'ocultar' : 'ver detalle'}
          </button>
        </div>
      </div>

      {/* Popup — overlays the card */}
      {open && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 200,
          background: 'rgba(255,255,255,0.40)',
          backdropFilter: 'blur(28px)',
          WebkitBackdropFilter: 'blur(28px)',
          border: '0.5px solid rgba(0,0,0,0.06)',
          borderRadius: 10,
          boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
          overflow: 'hidden',
        }}>
          {/* Popup header */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 14px', borderBottom:'0.5px solid rgba(0,0,0,0.05)' }}>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
              Contestadas — {s.answered||0}
            </p>
            <button
              onClick={() => setOpen(false)}
              style={{ background:'rgba(0,0,0,0.06)', border:'none', cursor:'pointer', padding:'1px 7px 2px', color:'var(--text-secondary)', fontSize:13, fontWeight:500, lineHeight:1, borderRadius:6, transition:'background 0.15s', fontFamily:'sans-serif' }}
              onMouseEnter={e => e.currentTarget.style.background='rgba(0,0,0,0.14)'}
              onMouseLeave={e => e.currentTarget.style.background='rgba(0,0,0,0.06)'}
              aria-label="Cerrar"
              title="Cerrar"
            >✕</button>
          </div>

          {/* Popup body */}
          <div style={{ padding:'6px 14px 12px' }}>
            {rows.map((r, i) => (
              <div key={i} style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 0', borderBottom: i===rows.length-1?'none':'0.5px solid rgba(0,0,0,0.05)' }}>
                <span style={{ fontSize:11, color:'var(--text-secondary)', width:130, flexShrink:0 }}>{r.label}</span>
                <div style={{ flex:1, background:'rgba(0,0,0,0.05)', borderRadius:3, height:4, overflow:'hidden' }}>
                  <div style={{ width:pct(r.value,total)+'%', height:4, background:r.color, borderRadius:3, minWidth:r.value>0?3:0 }} />
                </div>
                <span style={{ fontSize:11, fontWeight:500, color:'var(--text-primary)', width:22, textAlign:'right', flexShrink:0 }}>{r.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function FRow({ label, value, total, color, last }) {
  const p = pct(value, total)
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 0', borderBottom: last?'none':'0.5px solid var(--border)' }}>
      <span style={{ fontSize:11, color:'var(--text-secondary)', width:110, flexShrink:0 }}>{label}</span>
      <div style={{ flex:1, background:'var(--surface-1)', borderRadius:3, height:4, overflow:'hidden' }}>
        <div style={{ width:`${p}%`, height:4, background:color, borderRadius:3, minWidth:value>0?3:0 }} />
      </div>
      <span style={{ fontSize:11, fontWeight:500, color:'var(--text-primary)', width:18, textAlign:'right', flexShrink:0 }}>{value}</span>
      <span style={{ fontSize:10, color:'var(--text-muted)', width:30, textAlign:'right', flexShrink:0 }}>{p}%</span>
    </div>
  )
}

function ORow({ label, value, total, color, last }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:7, padding:'5px 0', borderBottom: last?'none':'0.5px solid var(--border)' }}>
      <span style={{ width:6, height:6, borderRadius:'50%', background:color, flexShrink:0 }} />
      <span style={{ fontSize:11, color:'var(--text-secondary)', flex:1 }}>{label}</span>
      <span style={{ fontSize:11, fontWeight:500, color:'var(--text-primary)' }}>{value}</span>
      <span style={{ fontSize:10, color:'var(--text-muted)', width:30, textAlign:'right' }}>{pct(value,total)}%</span>
    </div>
  )
}

function Insight({ icon, text, type, last }) {
  const c = type==='warn'?'var(--text-warning)':type==='ok'?'var(--text-success)':'var(--text-accent)'
  return (
    <div style={{ display:'flex', alignItems:'flex-start', gap:7, padding:'5px 0', borderBottom:last?'none':'0.5px solid var(--border)' }}>
      <i className={`ti ti-${icon}`} style={{ fontSize:12, color:c, flexShrink:0, marginTop:2 }} aria-hidden="true" />
      <p style={{ fontSize:11, color:'var(--text-primary)', lineHeight:1.55 }}
         dangerouslySetInnerHTML={{ __html:text }} />
    </div>
  )
}

// ── AI Chat Widget ──────────────────────────────────────────────────────────
function AIChatWidget({ summary, extended, total, monthMetrics, agent, selectedDate, dateEnd }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bodyRef = useRef(null)

  const s = summary || {}, ex = extended || {}

  const send = async (text) => {
    if (!text.trim()) return
    const userMsg = { role: 'user', content: text.trim() }
    const newMsgs = [...messages, userMsg]
    setMessages(newMsgs)
    setInput('')
    setLoading(true)

    try {
      const data = await aiChat({
        messages: newMsgs.map(m => ({ role: m.role, content: m.content })),
        agent_id: agent?.id,
        date_from: selectedDate,
        date_to: dateEnd || selectedDate,
      })
      setMessages([...newMsgs, { role: 'assistant', content: data.reply || data.message || 'Sin respuesta.' }])
    } catch (err) {
      setMessages([...newMsgs, { role: 'assistant', content: 'Conexión no disponible. Verificá la configuración del API.' }])
    }
    setLoading(false)
  }

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [messages, loading])

  const chips = []
  if (total > 0) chips.push('Resumen del día')
  if ((s.cancelled||0) > 0) chips.push('¿Por qué cancelan?')
  chips.push('Mejor horario')
  if ((s.no_response||0) > 3) chips.push('Sin interacción')
  if (total > 0) chips.push('Comparar semanas')

  const accentBg = 'rgba(37,99,235,0.08)'
  const accentText = '#2563eb'
  const accentSolid = '#2563eb'

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'#fafbfc' }}>
      {/* Header */}
      <div style={{ padding:'10px 14px', borderBottom:'1px solid #eef0f4', display:'flex', justifyContent:'space-between', alignItems:'center', background:'#fff' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <div style={{ width:22, height:22, borderRadius:'50%', background:'linear-gradient(135deg, #2563eb, #003B71)', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 6px rgba(37,99,235,0.25)' }}>
            <span style={{ fontSize:10, color:'#fff' }}>✦</span>
          </div>
          <div>
            <span style={{ fontSize:12, fontWeight:600, color:'#0C1A3C', letterSpacing:'-0.01em' }}>Análisis AI</span>
            <span style={{ fontSize:8, color:'#2563eb', background:accentBg, padding:'1px 6px', borderRadius:8, marginLeft:6, fontWeight:500, letterSpacing:'0.02em' }}>BETA</span>
          </div>
        </div>
        {messages.length > 0 && (
          <button onClick={() => setMessages([])} style={{ background:'#f0f1f4', border:'none', cursor:'pointer', fontSize:10, color:'#888', padding:'3px 7px', borderRadius:6, transition:'background 0.15s' }}
            onMouseEnter={e=>e.currentTarget.style.background='#e4e5e9'}
            onMouseLeave={e=>e.currentTarget.style.background='#f0f1f4'}
            title="Limpiar chat">Limpiar</button>
        )}
      </div>

      {/* Messages */}
      <div ref={bodyRef} style={{ flex:1, padding:'12px 14px', overflowY:'auto', fontSize:12, lineHeight:1.6 }}>
        {messages.length === 0 && (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:10, padding:'8px 0' }}>
            <div style={{ width:36, height:36, borderRadius:'50%', background:'linear-gradient(135deg, rgba(37,99,235,0.08), rgba(0,59,113,0.06))', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <span style={{ fontSize:16, color:accentText }}>✦</span>
            </div>
            <div style={{ textAlign:'center' }}>
              <p style={{ fontSize:12, fontWeight:500, color:'#333', marginBottom:3 }}>¿Qué querés saber?</p>
              <p style={{ fontSize:10, color:'#999' }}>Preguntá sobre los datos del dashboard</p>
            </div>
            <div style={{ display:'flex', gap:5, flexWrap:'wrap', justifyContent:'center', maxWidth:280, marginTop:4 }}>
              {chips.map(c => (
                <button key={c} onClick={() => send(c)} style={{
                  fontSize:10, background:'#fff', border:'1px solid #e8eaef', borderRadius:16, padding:'5px 12px',
                  color:'#444', cursor:'pointer', transition:'all 0.15s', fontWeight:400,
                }}
                onMouseEnter={e=>{e.currentTarget.style.background=accentBg; e.currentTarget.style.borderColor=accentText; e.currentTarget.style.color=accentText}}
                onMouseLeave={e=>{e.currentTarget.style.background='#fff'; e.currentTarget.style.borderColor='#e8eaef'; e.currentTarget.style.color='#444'}}
                >{c}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} style={{ display:'flex', justifyContent: m.role==='user'?'flex-end':'flex-start', marginBottom:8, gap:6 }}>
            {m.role==='assistant' && (
              <div style={{ width:20, height:20, borderRadius:'50%', background:'linear-gradient(135deg, #2563eb, #003B71)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, marginTop:2, boxShadow:'0 1px 3px rgba(37,99,235,0.2)' }}>
                <span style={{ fontSize:8, color:'#fff' }}>✦</span>
              </div>
            )}
            <div style={{
              background: m.role==='user' ? '#2563eb' : '#fff',
              borderRadius: m.role==='user' ? '12px 12px 3px 12px' : '3px 12px 12px 12px',
              padding:'8px 12px', maxWidth:'82%',
              color: m.role==='user' ? '#fff' : '#333',
              fontSize:11, lineHeight:1.55,
              boxShadow: m.role==='user' ? '0 2px 8px rgba(37,99,235,0.2)' : '0 1px 4px rgba(0,0,0,0.06)',
              border: m.role==='user' ? 'none' : '0.5px solid #eef0f4',
            }} dangerouslySetInnerHTML={{ __html: m.content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />
          </div>
        ))}

        {loading && (
          <div style={{ display:'flex', gap:6, alignItems:'center', padding:'4px 0' }}>
            <div style={{ width:20, height:20, borderRadius:'50%', background:'linear-gradient(135deg, #2563eb, #003B71)', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 1px 3px rgba(37,99,235,0.2)' }}>
              <span style={{ fontSize:8, color:'#fff' }}>✦</span>
            </div>
            <div style={{ background:'#fff', border:'0.5px solid #eef0f4', borderRadius:'3px 12px 12px 12px', padding:'8px 12px', boxShadow:'0 1px 4px rgba(0,0,0,0.06)' }}>
              <div style={{ display:'flex', gap:4 }}>
                <div style={{ width:5, height:5, borderRadius:'50%', background:accentText, animation:'chat-dot 1.2s infinite' }} />
                <div style={{ width:5, height:5, borderRadius:'50%', background:accentText, animation:'chat-dot 1.2s 0.2s infinite' }} />
                <div style={{ width:5, height:5, borderRadius:'50%', background:accentText, animation:'chat-dot 1.2s 0.4s infinite' }} />
              </div>
            </div>
            <style>{`@keyframes chat-dot{0%,80%{opacity:0.2}40%{opacity:1}}`}</style>
          </div>
        )}

        {messages.length > 0 && !loading && (
          <div style={{ display:'flex', gap:4, flexWrap:'wrap', marginTop:6, paddingLeft:26 }}>
            {chips.slice(0,3).map(c => (
              <button key={c} onClick={() => send(c)} style={{
                fontSize:9, background:'#fff', border:'1px solid #e8eaef', borderRadius:12, padding:'3px 9px',
                color:'#666', cursor:'pointer', transition:'all 0.15s',
              }}
              onMouseEnter={e=>{e.currentTarget.style.borderColor=accentText; e.currentTarget.style.color=accentText}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor='#e8eaef'; e.currentTarget.style.color='#666'}}
              >{c}</button>
            ))}
          </div>
        )}
      </div>

      {/* Input */}
      <div style={{ padding:'8px 10px', borderTop:'1px solid #eef0f4', display:'flex', gap:6, alignItems:'center', background:'#fff' }}>
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key==='Enter' && !loading && send(input)}
          placeholder="Preguntá sobre los datos..."
          disabled={loading}
          style={{ flex:1, fontSize:11, padding:'8px 12px', background:'#f5f6f8', border:'1px solid #e8eaef', borderRadius:20, outline:'none', color:'#333', transition:'border 0.15s' }}
          onFocus={e => e.currentTarget.style.borderColor='#2563eb'}
          onBlur={e => e.currentTarget.style.borderColor='#e8eaef'}
        />
        <button
          onClick={() => send(input)}
          disabled={loading || !input.trim()}
          style={{
            width:28, height:28, borderRadius:'50%',
            background: input.trim() ? 'linear-gradient(135deg, #2563eb, #003B71)' : '#e8eaef',
            border:'none', cursor: input.trim()?'pointer':'default',
            display:'flex', alignItems:'center', justifyContent:'center',
            transition:'all 0.2s',
            boxShadow: input.trim() ? '0 2px 8px rgba(37,99,235,0.3)' : 'none',
          }}
        >
          <span style={{ fontSize:13, color: input.trim() ? '#fff' : '#bbb', lineHeight:1, fontWeight:500 }}>↑</span>
        </button>
      </div>
    </div>
  )
}

// ── Outcomes chart con leyenda clickeable ────────────────────────────────────
const OUTCOME_KEYS = [
  { key:'Confirmadas', color:'#16a34a' },
  { key:'Canceladas', color:'#dc2626' },
  { key:'Reagendadas', color:'#d97706' },
  { key:'Sin interacción', color:'#9ca3af' },
  { key:'No contestaron', color:'#d1d5db' },
]

function OutcomesChart({ monthDays, active, onToggle }) {
  const isEmpty = monthDays.every(d => OUTCOME_KEYS.reduce((s,k) => s + (d[k.key]||0), 0) === 0)

  return (
    <div>
      <CardTitle>Outcomes — mes</CardTitle>
      {isEmpty ? (
        <p style={{ fontSize:11, color:'var(--text-muted)', textAlign:'center', padding:'1.5rem 0' }}>Sin datos aún</p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={monthDays} barSize={active ? 14 : 10} margin={{ top:4, right:4, bottom:0, left:-4 }}>
              <XAxis dataKey="date" tick={{ fontSize:9, fill:'var(--text-muted)' }} tickLine={false} axisLine={false} interval={4} />
              <YAxis tick={{ fontSize:9, fill:'var(--text-muted)' }} tickLine={false} axisLine={false} width={24} allowDecimals={false} />
              <Tooltip
                contentStyle={{ fontSize:11, border:'none', borderRadius:8, background:'rgba(12,26,60,0.92)', color:'#fff', boxShadow:'0 4px 16px rgba(0,0,0,0.18)', padding:'8px 12px' }}
                itemStyle={{ color:'#fff', fontSize:10, padding:'1px 0' }}
                labelStyle={{ color:'rgba(255,255,255,0.7)', fontSize:10, marginBottom:4, fontWeight:600 }}
                cursor={{ fill:'rgba(55,138,221,0.10)', radius:3 }}
                labelFormatter={l => `Día ${l}`}
              />
              {OUTCOME_KEYS.map((o, i) => {
                if (active && active !== o.key) return null
                return (
                  <Bar
                    key={o.key}
                    dataKey={o.key}
                    stackId={active ? undefined : 'a'}
                    fill={o.color}
                    radius={active || i === OUTCOME_KEYS.length-1 ? [2,2,0,0] : [0,0,0,0]}
                  />
                )
              })}
            </BarChart>
          </ResponsiveContainer>

          {/* Leyenda clickeable */}
          <div style={{ display:'flex', gap:6, marginTop:6, flexWrap:'wrap', justifyContent:'center' }}>
            {OUTCOME_KEYS.map(o => {
              const isActive = !active || active === o.key
              return (
                <button
                  key={o.key}
                  onClick={() => onToggle(o.key)}
                  style={{
                    display:'flex', alignItems:'center', gap:4,
                    background: active === o.key ? 'rgba(0,0,0,0.06)' : 'none',
                    border: 'none', borderRadius: 4, padding:'2px 6px',
                    cursor:'pointer', opacity: isActive ? 1 : 0.35,
                    transition: 'opacity 0.15s, background 0.15s',
                  }}
                >
                  <div style={{ width:8, height:8, borderRadius:'50%', background:o.color }} />
                  <span style={{ fontSize:9, color:'var(--text-primary)' }}>{o.key}</span>
                </button>
              )
            })}
            {active && (
              <button
                onClick={() => onToggle(null)}
                style={{ fontSize:9, color:'var(--text-accent)', background:'none', border:'none', cursor:'pointer', padding:'2px 6px', textDecoration:'underline', textDecorationStyle:'dotted' }}
              >ver todos</button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ── Heatmap de contactabilidad ──────────────────────────────────────────────
const HOURS = Array.from({length:24},(_,i)=>i)
const DAY_LABELS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']

function ContactHeatmap({ agentId, dateFrom, dateTo }) {
  const [grid, setGrid] = useState(null)
  const [hoveredCell, setHoveredCell] = useState(null)
  const [loading, setLoading] = useState(false)

  // Selected day of week highlight
  const selD = new Date(dateTo || dateFrom || today())
  const selDow = (() => { let dow = selD.getDay()-1; return dow<0?6:dow })()
  const isSingleDay = dateFrom === dateTo

  useEffect(() => {
    const from = dateFrom || today()
    const to = dateTo || from
    let cancelled = false

    async function fetchAll() {
      setLoading(true)
      let all = [], cursor = undefined, pages = 0
      do {
        const res = await getConversations({ agent_id: agentId, from, to, limit: 100, paginate: 'offset', cursor })
        all = [...all, ...(res.conversations || [])]
        cursor = res.next_cursor
      } while (cursor && !cancelled && ++pages < 100)
      all = [...new Map(all.map(r => [r.id, r])).values()]

      if (cancelled) return
      const g = DAY_LABELS.map(() => HOURS.map(() => ({ total:0, answered:0 })))
      all.forEach(c => {
        const d = new Date(c.started_at || c.created_at)
        if (isNaN(d)) return
        let dow = d.getDay() - 1; if (dow < 0) dow = 6
        const h = d.getHours()
        g[dow][h].total++
        if (c.outcome && !['no_answer','failed','voicemail'].includes(c.outcome)) g[dow][h].answered++
      })
      setGrid(g)
      setLoading(false)
    }

    fetchAll().catch(() => { setGrid(null); setLoading(false) })
    return () => { cancelled = true }
  }, [agentId, dateFrom, dateTo])

  const maxTotal = grid ? Math.max(1, ...grid.flat().map(c=>c.total)) : 1

  function cellColor(cell) {
    if (!cell || cell.total===0) return 'rgba(0,0,0,0.025)'
    const rate = cell.answered / cell.total
    // Single color (teal) — opacity encodes contactability rate
    const alpha = 0.30 + rate * 0.65
    return `rgba(37,99,235,${alpha.toFixed(2)})`
  }

  // Label for the period shown
  const periodLabel = (() => {
    if (!dateFrom) return ''
    if (dateFrom === dateTo) return dateFrom
    return `${dateFrom} → ${dateTo}`
  })()

  return (
    <div style={{ display:'flex', flexDirection:'column', flex:1 }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
        <p style={{ fontSize:11, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.01em' }}>Contactabilidad por horario</p>
        {periodLabel && <span style={{ fontSize:9, color:'var(--text-muted)' }}>{periodLabel}</span>}
      </div>

      {!grid && !loading ? (
        <p style={{ fontSize:10, color:'var(--text-muted)', textAlign:'center', padding:'0.3rem 0' }}>Sin datos</p>
      ) : (
        <div className="dash-heatmap-scroll" style={{ position:'relative', flex:1, display:'flex', flexDirection:'column', justifyContent:'center', opacity: loading ? 0.4 : 1, transition:'opacity 0.2s' }}>
          {loading && (
            <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', zIndex:10 }}>
              <div style={{
                width:20, height:20, border:'2.5px solid rgba(37,99,235,0.2)',
                borderTopColor:'rgba(37,99,235,0.8)', borderRadius:'50%',
                animation:'hm-spin 0.7s linear infinite',
              }} />
              <style>{`@keyframes hm-spin{to{transform:rotate(360deg)}}`}</style>
            </div>
          )}
          {/* Horas header */}
          <div className="dash-heatmap-grid" style={{ display:'grid', gridTemplateColumns:'24px repeat(24,1fr)', gap:1 }}>
            <div />
            {HOURS.map(h => (
              <div key={h} style={{ fontSize:7, color:'var(--text-muted)', textAlign:'center', lineHeight:1 }}>
                {h%3===0 ? h : ''}
              </div>
            ))}
          </div>

          {/* Grid */}
          <div style={{ display:'flex', flexDirection:'column', gap:2, marginTop:3 }}>
          {DAY_LABELS.map((day, di) => {
            const isSelRow = isSingleDay && di === selDow
            const hasData = grid ? grid[di].some(c => c.total > 0) : false
            return (
              <div key={day} className="dash-heatmap-grid" style={{ display:'grid', gridTemplateColumns:'24px repeat(24,1fr)', gap:1, background: isSelRow ? 'rgba(55,138,221,0.06)' : 'transparent', borderRadius:3, padding:'2px 0' }}>
                <span style={{ fontSize:8, color: isSelRow ? 'var(--text-accent)' : hasData ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: isSelRow || hasData ? 600 : 400, display:'flex', alignItems:'center' }}>{day}</span>
                {HOURS.map(h => {
                  const cell = grid ? grid[di][h] : {total:0,answered:0}
                  const isHovered = hoveredCell?.d===di && hoveredCell?.h===h
                  return (
                    <div
                      key={h}
                      onMouseEnter={() => setHoveredCell({d:di,h})}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{
                        height:22, borderRadius:2.5,
                      background: cellColor(cell),
                      cursor: cell.total>0 ? 'pointer' : 'default',
                      outline: isHovered && cell.total>0 ? '1.5px solid var(--text-accent)' : 'none',
                      transition: 'outline 0.1s',
                    }}
                  />
                )
              })}
            </div>
            )
          })}
          </div>

          {/* Tooltip flotante */}
          {hoveredCell && grid && grid[hoveredCell.d][hoveredCell.h].total > 0 && (
            <div style={{
              position:'absolute', bottom:'calc(100% + 4px)', left:'50%', transform:'translateX(-50%)',
              background:'rgba(12,26,60,0.92)', color:'#fff', fontSize:10, lineHeight:1.5,
              padding:'5px 9px', borderRadius:6, whiteSpace:'nowrap', zIndex:50,
              boxShadow:'0 4px 12px rgba(0,0,0,0.15)',
            }}>
              <strong>{DAY_LABELS[hoveredCell.d]} {hoveredCell.h}:00–{hoveredCell.h}:59</strong><br/>
              {grid[hoveredCell.d][hoveredCell.h].answered}/{grid[hoveredCell.d][hoveredCell.h].total} contestadas · {Math.round((grid[hoveredCell.d][hoveredCell.h].answered/grid[hoveredCell.d][hoveredCell.h].total)*100)}%
            </div>
          )}

          {/* Leyenda */}
          <div style={{ display:'flex', gap:6, marginTop:4, justifyContent:'center', alignItems:'center' }}>
            <span style={{ fontSize:7, color:'var(--text-muted)' }}>Baja</span>
            <div style={{ display:'flex', gap:1 }}>
              {[0.30,0.45,0.60,0.75,0.95].map((a,i) => (
                <div key={i} style={{ width:14, height:8, borderRadius:1.5, background:`rgba(37,99,235,${a})` }} />
              ))}
            </div>
            <span style={{ fontSize:7, color:'var(--text-muted)' }}>Alta</span>
            <div style={{ width:1, height:8, background:'var(--border)', margin:'0 2px' }} />
            <div style={{ width:14, height:8, borderRadius:1.5, background:'rgba(0,0,0,0.025)' }} />
            <span style={{ fontSize:7, color:'var(--text-muted)' }}>Sin datos</span>
          </div>
        </div>
      )}
    </div>
  )
}

function LegacyDashboard() {
  const { selectedAgent } = useAgent()
  const AGENT_ID = selectedAgent.id
  const [summary,     setSummary]     = useState(null)
  const [extended,    setExtended]    = useState(null)
  const [uniqueSummary, setUniqueSummary] = useState(null)
  const [uniqueTotal,   setUniqueTotal]   = useState(null)
  const [uniqueOnly,    setUniqueOnly]    = useState(false)
  const [weekMetrics, setWeekMetrics] = useState([])
  const [monthMetrics, setMonthMetrics] = useState([])
  const [agent,       setAgent]       = useState(null)
  const [usage,       setUsage]       = useState(null)
  const [loading,     setLoading]     = useState(true)
  // Sin esto, un error del API dejaba todo en null y la pantalla mostraba
  // "Sin llamadas hoy" — indistinguible de un día sin tráfico. El error solo
  // aparecía en la consola del navegador.
  const [loadError,   setLoadError]   = useState(null)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [outcomeFilter, setOutcomeFilter] = useState(null)
  const [selectedDate, setSelectedDate] = useState(today())
  const [dateEnd, setDateEnd] = useState(null) // null = single day, string = range end

  const fetchData = (from, to) => {
    const f = from || selectedDate
    const t = to || dateEnd || f
    getMetrics({ agent_id:AGENT_ID, period:'daily', from:f, to:t })
      .then(res => {
        setSummary(res.summary); setExtended(res.extended_summary||null)
        setUniqueSummary(res.unique_summary||null); setUniqueTotal(res.unique_total||null)
        setAgent(res.agent); setLastRefresh(new Date()); setLoadError(null)
      }).catch(err => { console.error(err); setLoadError(err) })
      .finally(() => setLoading(false))
    const d7 = new Date(); d7.setDate(d7.getDate()-6)
    getMetrics({ agent_id:AGENT_ID, period:'daily', from:d7.toISOString().slice(0,10), to:today() })
      .then(res => setWeekMetrics(res.metrics||[])).catch(console.error)
    const d30 = new Date(); d30.setDate(d30.getDate()-29)
    getMetrics({ agent_id:AGENT_ID, period:'daily', from:d30.toISOString().slice(0,10), to:today() })
      .then(res => setMonthMetrics(res.metrics||[])).catch(console.error)
    getElevenLabsUsage().then(setUsage).catch(console.error)
  }

  useEffect(() => { fetchData(selectedDate, dateEnd); const i=setInterval(()=>fetchData(selectedDate, dateEnd),10000); return ()=>clearInterval(i) }, [selectedDate, dateEnd])

  const s = (uniqueOnly && uniqueSummary) ? uniqueSummary : (summary||{}), ex = extended||{}, total = uniqueOnly && uniqueTotal ? uniqueTotal : (s.total_calls||0)

  const insights = []
  if (total > 0) {
    const np = pct(s.no_response||0, total)
    if (np >= 50) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>${np}% sin interacción</strong> — el agente contacta pero no obtiene respuesta.` })
    if ((s.answer_rate_pct||0)===100) insights.push({ icon:'phone-check', type:'ok', text:`<strong>Tasa de contacto 100%</strong> — todos los números activos.` })
    else if ((s.answer_rate_pct||0)<50) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>Contacto bajo (${s.answer_rate_pct}%)</strong> — revisar horario de marcación.` })
    if ((s.resolved_by_ai_pct||0)===0) insights.push({ icon:'robot', type:'warn', text:`<strong>0% resueltas por IA</strong> — ninguna llamada en confirm o cancel.` })
    else if ((s.resolved_by_ai_pct||0)>=70) insights.push({ icon:'check', type:'ok', text:`<strong>Resolución IA ${s.resolved_by_ai_pct}%</strong> — agente funcionando bien.` })
    if (ex.tool_execution_rate >= 80) insights.push({ icon:'check', type:'ok', text:`<strong>Tool ejecutado ${ex.tool_execution_rate}%</strong> — helios callback funcionando.` })
    else if (ex.tool_execution_rate != null) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>Tool ejecutado ${ex.tool_execution_rate}%</strong> — revisar configuración async.` })
    if (ex.avg_turns_to_resolution > 8) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>${ex.avg_turns_to_resolution} turnos promedio</strong> — alto. Objetivo ≤ 8.` })
    if (s.avg_duration_secs != null) insights.push({ icon:'clock', type:'info', text:`<strong>Duración ${fmtDur(s.avg_duration_secs)}</strong> — ${s.avg_duration_secs<120?'flujo eficiente.':'puede indicar confusión.'}` })
  } else {
    insights.push(loadError
      ? { icon:'alert-triangle', type:'warn', text:'<strong>No se pudo cargar las métricas.</strong> Los ceros de arriba no significan que no hubo llamadas.' }
      : { icon:'info-circle', type:'info', text:'Sin llamadas hoy. Inicia una desde <strong>Llamadas</strong>.' })
  }

  const days = []
  for (let i=6;i>=0;i--) {
    const d=new Date(); d.setDate(d.getDate()-i)
    const row=weekMetrics.find(m=>m.date===d.toISOString().slice(0,10))
    days.push({ date:['Do','Lu','Ma','Mi','Ju','Vi','Sa'][d.getDay()], calls:row?.total_calls||0 })
  }

  const monthDays = []
  for (let i=29;i>=0;i--) {
    const d=new Date(); d.setDate(d.getDate()-i)
    const ds=d.toISOString().slice(0,10)
    const row=monthMetrics.find(m=>m.date===ds)
    monthDays.push({
      date: d.getDate().toString(),
      Confirmadas: row?.confirmed||0,
      Canceladas: row?.cancelled||0,
      Reagendadas: row?.rescheduled||0,
      'Sin interacción': row?.no_response||0,
      'No contestaron': (row?.total_calls||0)-(row?.answered||0),
    })
  }

  // ── Trend insights (últimos 7 días vs 7 anteriores) ───────────────────────
  const trendInsights = []
  if (monthMetrics.length >= 7) {
    const recent = monthMetrics.slice(-7)
    const prev = monthMetrics.slice(-14, -7)
    if (prev.length >= 3) {
      const sum = (arr, k) => arr.reduce((a,m) => a + (m[k]||0), 0)
      const delta = (curr, prev) => prev > 0 ? Math.round(((curr-prev)/prev)*100) : (curr > 0 ? 100 : 0)
      const dayNames=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']

      // Mapping de filtro a campos de la API
      const filterMap = {
        'Confirmadas': 'confirmed',
        'Canceladas': 'cancelled',
        'Reagendadas': 'rescheduled',
        'Sin interacción': 'no_response',
        'No contestaron': null, // calculated
      }

      if (!outcomeFilter || outcomeFilter === 'Confirmadas') {
        const r = sum(recent,'confirmed'), p = sum(prev,'confirmed'), d = delta(r,p)
        if (Math.abs(d)>=15 && r+p>2)
          trendInsights.push({ icon:d>0?'trending-up':'trending-down', type:d>0?'ok':'warn',
            text:`<strong>Confirmadas ${d>0?'+':''}${d}%</strong> vs semana anterior${r>p?' — buen ritmo.':' — revisar flujo del agente.'}` })
        if (outcomeFilter === 'Confirmadas') {
          const avg7 = Math.round(r/7)
          trendInsights.push({ icon:'info-circle', type:'info', text:`Promedio: <strong>${avg7} confirmadas/día</strong> últimos 7 días.` })
          const dayC=[0,0,0,0,0,0,0]; recent.forEach(m=>{const d=new Date(m.date).getDay(); dayC[d]+=(m.confirmed||0)})
          let bd=-1,bv=0; dayC.forEach((v,i)=>{if(v>bv){bv=v;bd=i}}); if(bd>=0&&bv>0) trendInsights.push({icon:'calendar',type:'ok',text:`Mejor día para confirmar: <strong>${dayNames[bd]}</strong> (${bv} esta semana).`})
        }
      }
      if (!outcomeFilter || outcomeFilter === 'Canceladas') {
        const r = sum(recent,'cancelled'), p = sum(prev,'cancelled'), d = delta(r,p)
        if (Math.abs(d)>=15 && r+p>2)
          trendInsights.push({ icon:d>0?'trending-up':'trending-down', type:d>0?'warn':'ok',
            text:`<strong>Canceladas ${d>0?'+':''}${d}%</strong> vs semana anterior${d>0?' — investigar motivo.':' — mejora.'}` })
        if (outcomeFilter === 'Canceladas') {
          const avg7 = Math.round(r/7)
          trendInsights.push({ icon:'info-circle', type:'info', text:`Promedio: <strong>${avg7} canceladas/día</strong> últimos 7 días.` })
          const rAns=sum(recent,'answered'); if(rAns>0) trendInsights.push({icon:'alert-triangle',type:r/rAns>0.3?'warn':'info', text:`<strong>${pct(r,rAns)}% de contestadas</strong> terminan en cancelación.`})
        }
      }
      if (!outcomeFilter || outcomeFilter === 'Reagendadas') {
        const r = sum(recent,'rescheduled'), p = sum(prev,'rescheduled'), d = delta(r,p)
        if (Math.abs(d)>=20 && r+p>1)
          trendInsights.push({ icon:d>0?'trending-up':'trending-down', type:'info',
            text:`<strong>Reagendadas ${d>0?'+':''}${d}%</strong> vs semana anterior.` })
        if (outcomeFilter === 'Reagendadas') {
          const rAns=sum(recent,'answered'); if(rAns>0) trendInsights.push({icon:'info-circle',type:'info', text:`<strong>${pct(r,rAns)}% de contestadas</strong> piden reagendar.`})
        }
      }
      if (!outcomeFilter || outcomeFilter === 'Sin interacción') {
        const r = sum(recent,'no_response'), p = sum(prev,'no_response'), d = delta(r,p)
        if (Math.abs(d)>=20 && r+p>3)
          trendInsights.push({ icon:'alert-triangle', type:'warn',
            text:`<strong>Sin interacción ${d>0?'+':''}${d}%</strong> — ${d>0?'posible problema de horario o listado.':'mejora en engagement.'}` })
        if (outcomeFilter === 'Sin interacción') {
          const rAns=sum(recent,'answered'); if(rAns>0) trendInsights.push({icon:'info-circle',type:r/rAns>0.4?'warn':'info', text:`<strong>${pct(r,rAns)}% de contestadas</strong> sin interacción — el cliente contesta pero no responde al agente.`})
          const dayNR=[0,0,0,0,0,0,0]; recent.forEach(m=>{const d=new Date(m.date).getDay(); dayNR[d]+=(m.no_response||0)})
          let wd=-1,wv=0; dayNR.forEach((v,i)=>{if(v>wv){wv=v;wd=i}}); if(wd>=0&&wv>0) trendInsights.push({icon:'calendar',type:'warn',text:`Peor día: <strong>${dayNames[wd]}</strong> (${wv} sin interacción).`})
        }
      }
      if (!outcomeFilter || outcomeFilter === 'No contestaron') {
        const rTot=sum(recent,'total_calls'), pTot=sum(prev,'total_calls'), rAns=sum(recent,'answered'), pAns=sum(prev,'answered')
        const dContact = rTot>0 && pTot>0 ? pct(rAns,rTot) - pct(pAns,pTot) : 0
        if (Math.abs(dContact)>=8)
          trendInsights.push({ icon:dContact>0?'phone-check':'phone-off', type:dContact>0?'ok':'warn',
            text:`<strong>Contactabilidad ${dContact>0?'+':''}${dContact}pp</strong> vs semana anterior.` })
        if (outcomeFilter === 'No contestaron') {
          const noAns = rTot-rAns
          if(rTot>0) trendInsights.push({icon:'info-circle',type:'info', text:`<strong>${pct(noAns,rTot)}% no contestaron</strong> (${noAns} de ${rTot}) últimos 7 días.`})
        }
      }
      // Best/worst day (solo en vista general)
      if (!outcomeFilter) {
        const dayTotals=[0,0,0,0,0,0,0], dayAns=[0,0,0,0,0,0,0]
        recent.forEach(m=>{const d=new Date(m.date).getDay(); dayTotals[d]+=(m.total_calls||0); dayAns[d]+=(m.answered||0)})
        let bestDay=-1,bestRate=0,worstDay=-1,worstRate=100
        dayTotals.forEach((t,i)=>{if(t>=3){const r=pct(dayAns[i],t); if(r>bestRate){bestRate=r;bestDay=i} if(r<worstRate){worstRate=r;worstDay=i}}})
        if(bestDay>=0&&worstDay>=0&&bestDay!==worstDay&&bestRate-worstRate>=15)
          trendInsights.push({icon:'calendar',type:'info', text:`Mejor día: <strong>${dayNames[bestDay]} (${bestRate}%)</strong> · Peor: <strong>${dayNames[worstDay]} (${worstRate}%)</strong>`})
      }
    }
  }

  const el = usage?.subscription
  const elPct   = el?.usage_percent||0
  const elColor = elPct>=90?'var(--fill-danger)':elPct>=70?'#d97706':'var(--fill-success)'
  const elTC    = elPct>=90?'var(--text-danger)':elPct>=70?'#b45309':'var(--text-success)'
  const elLabel = elPct>=90?'Crítico':elPct>=70?'Moderado':'Normal'

  if (loading) return <PageLoader label="Cargando dashboard…" />

  // ── Grid responsive via CSS custom property approach ──────────────────────
  const gridStyle4 = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: 9,
    marginBottom: 9
  }

  return (
    <div className="page-pad" style={{ padding:'1.5rem 1.75rem' }}>

      {/* Header */}
      <div className="page-header" style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
        <div>
          <h1 style={{ fontSize:17, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.01em' }}>Dashboard</h1>
          <p style={{ fontSize:11, color:'var(--text-muted)', marginTop:3 }}>
            {agent?`${agent.name} — ${agent.client}, ${agent.country}`:'—'}
          </p>
        </div>
        <div className="page-header-actions" style={{ display:'flex', alignItems:'center', gap:8 }}>
          <label style={{ display:'flex', alignItems:'center', gap:5, cursor:'pointer', userSelect:'none' }}
            title="Muestra solo la última llamada por número de teléfono único">
            <input
              type="checkbox"
              checked={uniqueOnly}
              onChange={e => setUniqueOnly(e.target.checked)}
              style={{ width:13, height:13, accentColor:'var(--text-accent)', cursor:'pointer' }}
            />
            <span style={{ fontSize:10, color: uniqueOnly ? 'var(--text-accent)' : 'var(--text-muted)', fontWeight: uniqueOnly ? 600 : 400 }}>
              Únicos
            </span>
            {uniqueOnly && uniqueTotal != null && (
              <span style={{ fontSize:9, color:'var(--text-muted)' }}>({uniqueTotal})</span>
            )}
          </label>
          <div style={{ width:1, height:16, background:'var(--border)' }} />
          <STCSelector />
          <div style={{ width:1, height:16, background:'var(--border)' }} />
          <button
            onClick={() => { const d=new Date(selectedDate); d.setDate(d.getDate()-1); setSelectedDate(d.toISOString().slice(0,10)); if(!dateEnd) return; }}
            style={{ background:'none', border:'none', cursor:'pointer', fontSize:14, color:'var(--text-muted)', padding:'2px 4px' }}
          >‹</button>
          <div style={{ display:'flex', alignItems:'center', gap:3 }}>
            <input
              type="date"
              value={selectedDate}
              max={today()}
              onChange={e => { setSelectedDate(e.target.value); if(dateEnd && e.target.value > dateEnd) setDateEnd(null) }}
              style={{ background:'var(--surface-1)', border:'0.5px solid var(--border)', borderRadius:5, fontSize:10, color:'var(--text-primary)', padding:'3px 6px', cursor:'pointer', outline:'none' }}
            />
            <span style={{ fontSize:10, color:'var(--text-muted)' }}>→</span>
            <input
              type="date"
              value={dateEnd || ''}
              min={selectedDate}
              max={today()}
              onChange={e => setDateEnd(e.target.value || null)}
              placeholder="Fin"
              style={{ background:'var(--surface-1)', border:`0.5px solid ${dateEnd ? 'var(--text-accent)' : 'var(--border)'}`, borderRadius:5, fontSize:10, color: dateEnd ? 'var(--text-primary)' : 'var(--text-muted)', padding:'3px 6px', cursor:'pointer', outline:'none' }}
            />
          </div>
          <button
            onClick={() => { if(selectedDate<today()){const d=new Date(selectedDate); d.setDate(d.getDate()+1); setSelectedDate(d.toISOString().slice(0,10))} }}
            disabled={selectedDate>=today()}
            style={{ background:'none', border:'none', cursor:selectedDate>=today()?'default':'pointer', fontSize:14, color:selectedDate>=today()?'var(--border)':'var(--text-muted)', padding:'2px 4px' }}
          >›</button>
          {(selectedDate !== today() || dateEnd) && (
            <button
              onClick={() => { setSelectedDate(today()); setDateEnd(null) }}
              style={{ background:'var(--surface-1)', border:'0.5px solid var(--border)', borderRadius:5, fontSize:9, color:'var(--text-accent)', padding:'3px 7px', cursor:'pointer', fontWeight:500 }}
            >Hoy</button>
          )}
          {dateEnd && (
            <button
              onClick={() => setDateEnd(null)}
              style={{ background:'none', border:'none', cursor:'pointer', fontSize:11, color:'var(--text-muted)', padding:'2px 4px' }}
              title="Quitar rango"
            >✕</button>
          )}
          {lastRefresh && (
            <span style={{ fontSize:9, color:'var(--text-muted)' }}>
              {lastRefresh.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
            </span>
          )}
        </div>
      </div>

      {loadError && (
        <div style={{ background:'var(--surface-2)', border:'0.5px solid var(--text-danger, #dc2626)', borderRadius:8,
                      padding:'10px 12px', marginBottom:12, display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ flex:1 }}>
            <p style={{ fontSize:12, color:'var(--text-danger, #dc2626)', fontWeight:500 }}>
              No se pudo cargar las métricas{loadError.status ? ` (HTTP ${loadError.status})` : ''}.
            </p>
            <p style={{ fontSize:10, color:'var(--text-muted)', marginTop:2 }}>
              Las tarjetas de abajo pueden estar en cero por esto, no porque no haya llamadas.
              {loadError.message ? ` Detalle: ${loadError.message}` : ''}
            </p>
          </div>
          <button onClick={() => fetchData(selectedDate, dateEnd)}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:6, border:'0.5px solid var(--border)',
                     background:'var(--surface-1)', cursor:'pointer', color:'var(--text-primary)', whiteSpace:'nowrap' }}>
            Reintentar
          </button>
        </div>
      )}

      {/* Fila 1 — 4 stat cards operacionales */}
      <div className="dash-row-4" style={gridStyle4}>
        <StatCard label="Total llamadas" value={total||'—'} tooltip="Cantidad total de llamadas realizadas por el agente hoy." />
        <ContestadasCard
          value={total>0?pct(s.answered||0,total)+'%':'—'}
          sub={total>0?(s.answered||0)+' de '+total+' llamadas':undefined}
          color={total>0&&(s.answered||0)>0?'var(--text-accent)':undefined}
          tooltip="Porcentaje de llamadas donde el cliente contestó el teléfono."
          s={s} total={total} />
        <StatCard label="FCR con IA"
          value={total>0&&(s.answered||0)>0?`${pct((s.confirmed||0)+(s.cancelled||0)+(s.rescheduled||0), s.answered||0)}%`:'—'}
          sub={total>0?`${(s.confirmed||0)+(s.cancelled||0)+(s.rescheduled||0)} de ${s.answered||0} contestadas`:undefined}
          tooltip="Porcentaje de llamadas contestadas que el agente resolvió (confirmó, canceló o reagendó) sin escalar a un humano."
          color={total>0&&(s.answered||0)>0?(pct((s.confirmed||0)+(s.cancelled||0)+(s.rescheduled||0),s.answered||0)>=50?'var(--text-success)':'var(--text-danger)'):undefined} />
      </div>

      {/* Fila 2 — 4 stat cards de calidad */}
      <div className="dash-row-4" style={gridStyle4}>
        <StatCard label="Duración promedio"
          value={fmtDur(s.avg_duration_secs)}
          sub="objetivo < 2m"
          tooltip="Tiempo promedio de cada llamada contestada. Menos de 2 minutos indica un flujo eficiente." />
        <StatCard label="Ejecución tool"
          value={ex.tool_execution_rate!=null?`${ex.tool_execution_rate}%`:'—'}
          sub={ex.tool_execution_rate!=null?`${ex.tool_executed_count}/${ex.tool_execution_rate_base} calls`:undefined}
          color={ex.tool_execution_rate>=80?'var(--text-success)':ex.tool_execution_rate!=null?'var(--text-danger)':undefined}
          tooltip="Porcentaje de llamadas donde el agente ejecutó la herramienta de callback en Helios." />
        <StatCard label="Turnos al cierre"
          value={f1(ex.avg_turns_to_resolution)}
          sub="promedio confirm/cancel"
          tooltip="Cantidad promedio de turnos de conversación antes de que el cliente confirme o cancele. Objetivo ≤ 8." />
        <StatCard label="N° equivocado"
          value={`${s.wrong_number_rate??0}%`}
          sub="calidad padrón Helios"
          color={(s.wrong_number_rate||0)>10?'var(--text-danger)':'var(--text-primary)'}
          tooltip="Porcentaje de llamadas donde el número no correspondía al cliente. Mide la calidad de los datos del padrón." />
      </div>

      {/* Fila 3 — análisis: 4fr embudo | 5fr outcomes mes | 3fr insights */}
      <div className="dash-analysis" style={{ display:'grid', gridTemplateColumns:'4fr 5fr 3fr', gap:9, marginBottom:9 }}>
        <Card>
          <CardTitle>Embudo de outcomes{selectedDate===today()?' — hoy':''}</CardTitle>
          <FRow label="Realizadas"          value={total}                        total={total} color="var(--border-stronger)" />
          <FRow label="Contestadas"          value={s.answered||0}                total={total} color="#378ADD" />
          <FRow label="↳ Confirmadas"       value={s.confirmed||0}               total={total} color="#16a34a" />
          <FRow label="↳ Canceladas"        value={s.cancelled||0}               total={total} color="#dc2626" />
          <FRow label="↳ Reagendadas"       value={s.rescheduled||0}             total={total} color="#d97706" />
          <FRow label="↳ Sin interacción"   value={s.no_response||0}             total={total} color="var(--border-stronger)" />
          <FRow label="No conectaron"       value={total-(s.answered||0)}        total={total} color="var(--border-strong)" />
          <FRow label="↳ Sin respuesta"     value={s.no_answer||0}               total={total} color="#d1d5db" />
          <FRow label="↳ Buzón de voz"      value={s.voicemail||0}               total={total} color="#9ca3af" />
          <FRow label="↳ Fallidas"          value={s.failed||0}                  total={total} color="#ef4444" last />
        </Card>

        <Card tooltip="Haz clic en un estado de la leyenda para aislar su tendencia. Clic de nuevo para volver al stacked.">
          <OutcomesChart monthDays={monthDays} active={outcomeFilter} onToggle={k => setOutcomeFilter(f => k===null||f===k ? null : k)} />
        </Card>

        <Card>
          <CardTitle>{outcomeFilter ? `Tendencia · ${outcomeFilter}` : 'Tendencia mes'}</CardTitle>
          {trendInsights.length > 0 ? (
            trendInsights.map((ins,i) => <Insight key={'t'+i} {...ins} last={i===trendInsights.length-1} />)
          ) : (
            <p style={{ fontSize:11, color:'var(--text-muted)' }}>Sin datos suficientes para tendencia.</p>
          )}
        </Card>
      </div>

      {/* Costos del agente — semana / mes / año */}
      <CostsSection agentId={AGENT_ID} agentName={agent?.name || selectedAgent?.name} />

      {/* Fila 4 — AI chat + heatmap */}
      <div className="dash-2col" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:9, marginBottom:9 }}>
        <Card style={{ padding:0, overflow:'hidden', display:'flex', flexDirection:'column', minHeight:280 }}>
          <AIChatWidget summary={summary} extended={extended} total={total} monthMetrics={monthMetrics} agent={agent} selectedDate={selectedDate} dateEnd={dateEnd} />
        </Card>

        <Card style={{ padding:'10px 12px', display:'flex', flexDirection:'column' }}>
          <ContactHeatmap agentId={AGENT_ID} dateFrom={selectedDate} dateTo={dateEnd || selectedDate} />
        </Card>
      </div>
    </div>
  )
}

// Los agentes de llamadas ENTRANTES (Ana, Karla — flag `inbound` en useAgent) usan el dashboard inbound.
// Antonio (llamadas salientes) conserva el original sin cambios.
export default function Dashboard() {
  const { selectedAgent } = useAgent()
  return selectedAgent?.inbound ? <AnaDashboard /> : <LegacyDashboard />
}
