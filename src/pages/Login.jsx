import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle } from '../lib/firebase'

const css = `
@import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap');
.login-wrap { display:flex; min-height:100vh; font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif; }
.login-left { flex:0 0 40%; background:#ffffff; display:flex; align-items:center; justify-content:center; }
.login-form { width:100%; max-width:320px; padding:0 24px; }
.login-right { flex:0 0 60%; background:#13131f; position:relative; overflow:hidden; display:flex; flex-direction:column; justify-content:flex-end; padding:52px 64px; }
.login-eyebrow { font-size:11px; font-weight:500; color:#a1a1aa; letter-spacing:0.1em; text-transform:uppercase; margin:0 0 28px; }
.login-title { font-size:26px; font-weight:500; color:#09090b; letter-spacing:-0.02em; margin:0 0 8px; line-height:1.2; }
.login-sub { font-size:14px; color:#71717a; margin:0 0 40px; line-height:1.5; }
.login-btn { display:flex; align-items:center; justify-content:center; gap:10px; width:100%; padding:11px 16px; border:1px solid #e4e4e7; border-radius:10px; background:#fff; font-size:14px; color:#09090b; font-weight:500; cursor:pointer; transition:background 0.15s; }
.login-btn:hover { background:#fafafa; }
.login-error { margin-bottom:16px; padding:10px 14px; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; font-size:13px; color:#dc2626; }
.cw { font-family:'Caveat',cursive; opacity:0; }
@keyframes fadeup { 0%{opacity:0;transform:translateY(10px)} 100%{opacity:1;transform:translateY(0)} }
@keyframes pulse1 { 0%,100%{opacity:.90} 50%{opacity:.40} }
@keyframes pulse2 { 0%,100%{opacity:.80} 50%{opacity:.34} }
@keyframes pulse3 { 0%,100%{opacity:.86} 50%{opacity:.38} }
@keyframes pulse4 { 0%,100%{opacity:.76} 50%{opacity:.30} }
@keyframes pulse5 { 0%,100%{opacity:.84} 50%{opacity:.36} }
@keyframes pulse6 { 0%,100%{opacity:.74} 50%{opacity:.28} }
@keyframes pulse7 { 0%,100%{opacity:.68} 50%{opacity:.26} }
.cw1{animation:fadeup 2s cubic-bezier(.16,1,.3,1) .4s forwards,pulse1 6s ease-in-out 2.4s infinite}
.cw2{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 1.2s forwards,pulse2 7s ease-in-out 3.2s infinite}
.cw3{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 2.0s forwards,pulse3 5.5s ease-in-out 4.0s infinite}
.cw4{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 2.8s forwards,pulse4 8s ease-in-out 4.8s infinite}
.cw5{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 3.6s forwards,pulse5 6.5s ease-in-out 5.6s infinite}
.cw6{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 4.4s forwards,pulse6 7.5s ease-in-out 6.4s infinite}
.cw7{animation:fadeup 2s cubic-bezier(.16,1,.3,1) 5.2s forwards,pulse7 9s ease-in-out 7.2s infinite}
.chalk-svg { position:absolute; top:0; left:0; width:100%; height:100%; }
.chalk-caption { position:relative; z-index:2; }
.chalk-caption-title { font-size:20px; font-weight:500; color:#c8c8e0; letter-spacing:-0.01em; line-height:1.4; margin:0; }
`

export default function Login() {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleLogin() {
    setError('')
    setLoading(true)
    try {
      await signInWithGoogle()
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrap">
      <style>{css}</style>

      <div className="login-left">
        <div className="login-form">
          <p className="login-eyebrow">Connect</p>
          <h1 className="login-title">AI Agents Portal</h1>
          <p className="login-sub">Observabilidad de AI Agents</p>
          {error && <div className="login-error">{error}</div>}
          <button className="login-btn" onClick={handleLogin} disabled={loading}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            {loading ? 'Iniciando sesión...' : 'Continuar con Google'}
          </button>
        </div>
      </div>

      <div className="login-right">
        <svg className="chalk-svg" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {[100,200,300,400,500,600,700].map(y => (
            <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="#ffffff" strokeWidth="0.4" opacity="0.035"/>
          ))}
          <text className="cw cw1" x="48" y="92"  fontSize="48" fill="#e2e8f0" transform="rotate(-2,48,92)">Empatía</text>
          <text className="cw cw2" x="60" y="192" fontSize="40" fill="#93c5fd" transform="rotate(1.5,60,192)">Escucha activa</text>
          <text className="cw cw3" x="40" y="292" fontSize="52" fill="#f9a8d4" transform="rotate(-1,40,292)">Confianza</text>
          <text className="cw cw4" x="68" y="392" fontSize="42" fill="#6ee7b7" transform="rotate(2,68,392)">Claridad</text>
          <text className="cw cw5" x="50" y="492" fontSize="46" fill="#e2e8f0" transform="rotate(-1.5,50,492)">Resolución</text>
          <text className="cw cw6" x="56" y="592" fontSize="38" fill="#fcd34d" transform="rotate(1,56,592)">Conexión humana</text>
          <text className="cw cw7" x="52" y="692" fontSize="42" fill="#c4b5fd" transform="rotate(-2.5,52,692)">Experiencia</text>
        </svg>

        <div className="chalk-caption">
          <p className="chalk-caption-title">Experiencia centrada<br/>en el usuario</p>
        </div>
      </div>
    </div>
  )
}
