import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle } from '../lib/firebase'

const css = `
@import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap');
.login-wrap { display:flex; min-height:100vh; font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif; }
.login-left { flex:0 0 40%; background:#ffffff; display:flex; align-items:center; justify-content:center; }
.login-form { width:100%; max-width:320px; padding:0 32px; }
.login-right { flex:0 0 60%; background:#13131f; position:relative; overflow:hidden; display:flex; flex-direction:column; justify-content:flex-end; padding:52px 64px; }
.login-eyebrow { font-size:11px; font-weight:500; color:#a1a1aa; letter-spacing:0.1em; text-transform:uppercase; margin:0 0 28px; }
.login-title { font-size:26px; font-weight:500; color:#09090b; letter-spacing:-0.02em; margin:0 0 8px; line-height:1.2; }
.login-sub { font-size:14px; color:#71717a; margin:0 0 40px; line-height:1.5; }
.login-btn { display:flex; align-items:center; justify-content:center; gap:10px; width:100%; padding:11px 16px; border:1px solid #e4e4e7; border-radius:10px; background:#fff; font-size:14px; color:#09090b; font-weight:500; cursor:pointer; transition:background 0.15s; }
.login-btn:hover { background:#fafafa; }
.login-error { margin-bottom:16px; padding:10px 14px; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; font-size:13px; color:#dc2626; }
.cw { font-family:'Caveat',cursive; opacity:0; }
.chalk-svg { position:absolute; top:0; left:0; width:100%; height:100%; }
.chalk-caption { position:relative; z-index:2; }
.chalk-caption-title { font-size:20px; font-weight:500; color:#c8c8e0; letter-spacing:-0.01em; line-height:1.4; margin:0; }
@keyframes fadeup { 0%{opacity:0;transform:translateY(8px)} 100%{opacity:1;transform:translateY(0)} }
@keyframes breathe { 0%,100%{opacity:0.85} 50%{opacity:0.38} }
.cw-item { animation: fadeup 2s cubic-bezier(.16,1,.3,1) both, breathe 7s ease-in-out 2.5s infinite; }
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
          {/* Voicebot logo */}
          <div style={{ marginBottom:24, display:'flex', justifyContent:'center' }}>
            <svg width="72" height="72" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
              {/* Head */}
              <rect x="12" y="8" width="48" height="42" rx="14" fill="#0C1A3C"/>
              {/* Antenna */}
              <line x1="36" y1="8" x2="36" y2="2" stroke="#0C1A3C" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="36" cy="1" r="2.5" fill="#2563EB"/>
              {/* Eyes */}
              <circle cx="26" cy="26" r="5" fill="#2563EB">
                <animate attributeName="r" values="5;4.2;5" dur="3s" repeatCount="indefinite"/>
              </circle>
              <circle cx="46" cy="26" r="5" fill="#2563EB">
                <animate attributeName="r" values="5;4.2;5" dur="3s" repeatCount="indefinite"/>
              </circle>
              {/* Eye glint */}
              <circle cx="28" cy="24.5" r="1.5" fill="#fff" opacity="0.7"/>
              <circle cx="48" cy="24.5" r="1.5" fill="#fff" opacity="0.7"/>
              {/* Mouth — sound wave */}
              <path d="M24 38 Q30 42 36 38 Q42 34 48 38" stroke="#F37422" strokeWidth="2.5" strokeLinecap="round" fill="none">
                <animate attributeName="d" values="M24 38 Q30 42 36 38 Q42 34 48 38;M24 38 Q30 34 36 38 Q42 42 48 38;M24 38 Q30 42 36 38 Q42 34 48 38" dur="2s" repeatCount="indefinite"/>
              </path>
              {/* Body */}
              <rect x="22" y="52" width="28" height="12" rx="6" fill="#0C1A3C"/>
              {/* Sound waves left */}
              <path d="M8 22 Q4 28 8 34" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.4">
                <animate attributeName="opacity" values="0.4;0.1;0.4" dur="2s" repeatCount="indefinite"/>
              </path>
              <path d="M4 18 Q-2 28 4 38" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.2">
                <animate attributeName="opacity" values="0.2;0.05;0.2" dur="2s" begin="0.3s" repeatCount="indefinite"/>
              </path>
              {/* Sound waves right */}
              <path d="M64 22 Q68 28 64 34" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.4">
                <animate attributeName="opacity" values="0.4;0.1;0.4" dur="2s" repeatCount="indefinite"/>
              </path>
              <path d="M68 18 Q74 28 68 38" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.2">
                <animate attributeName="opacity" values="0.2;0.05;0.2" dur="2s" begin="0.3s" repeatCount="indefinite"/>
              </path>
            </svg>
          </div>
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
        <svg className="chalk-svg" viewBox="0 0 600 1932" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          {[84,168,252,336,420,504,588,672,756,840,924,1008,1092,1176,1260,1344,1428,1512,1596,1680,1764,1848].map(y => (
            <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="#ffffff" strokeWidth="0.4" opacity="0.03"/>
          ))}

          <text className="cw cw-item" x="48" y="78" fontSize="36" fill="#e2e8f0" transform="rotate(-2.5,48,78)" style={{animationDelay:`0.2s`}}>Empatía</text>
          <text className="cw cw-item" x="214" y="78" fontSize="24" fill="#93c5fd" transform="rotate(-1.5,214,78)" style={{animationDelay:`0.3s`}}>Escucha activa</text>
          <text className="cw cw-item" x="48" y="162" fontSize="32" fill="#f9a8d4" transform="rotate(-1.0,48,162)" style={{animationDelay:`0.4s`}}>Confianza</text>
          <text className="cw cw-item" x="234" y="162" fontSize="32" fill="#6ee7b7" transform="rotate(0,234,162)" style={{animationDelay:`0.5s`}}>Claridad</text>
          <text className="cw cw-item" x="48" y="246" fontSize="28" fill="#e2e8f0" transform="rotate(1.0,48,246)" style={{animationDelay:`0.6s`}}>Resolución</text>
          <text className="cw cw-item" x="230" y="246" fontSize="24" fill="#fcd34d" transform="rotate(1.5,230,246)" style={{animationDelay:`0.7s`}}>Conexión humana</text>
          <text className="cw cw-item" x="48" y="330" fontSize="28" fill="#c4b5fd" transform="rotate(2.5,48,330)" style={{animationDelay:`0.8s`}}>Experiencia</text>
          <text className="cw cw-item" x="245" y="330" fontSize="28" fill="#93c5fd" transform="rotate(-2.5,245,330)" style={{animationDelay:`0.9s`}}>Amabilidad</text>
          <text className="cw cw-item" x="48" y="414" fontSize="32" fill="#f9a8d4" transform="rotate(-1.5,48,414)" style={{animationDelay:`1.0s`}}>Paciencia</text>
          <text className="cw cw-item" x="234" y="414" fontSize="32" fill="#6ee7b7" transform="rotate(-1.0,234,414)" style={{animationDelay:`1.1s`}}>Precisión</text>
          <text className="cw cw-item" x="48" y="498" fontSize="36" fill="#e2e8f0" transform="rotate(0,48,498)" style={{animationDelay:`1.2s`}}>Rapidez</text>
          <text className="cw cw-item" x="214" y="498" fontSize="26" fill="#fcd34d" transform="rotate(1.0,214,498)" style={{animationDelay:`1.3s`}}>Satisfacción</text>
          <text className="cw cw-item" x="48" y="582" fontSize="28" fill="#c4b5fd" transform="rotate(1.5,48,582)" style={{animationDelay:`1.4s`}}>Compromiso</text>
          <text className="cw cw-item" x="230" y="582" fontSize="26" fill="#93c5fd" transform="rotate(2.5,230,582)" style={{animationDelay:`1.5s`}}>Transparencia</text>
          <text className="cw cw-item" x="48" y="666" fontSize="26" fill="#f9a8d4" transform="rotate(-2.5,48,666)" style={{animationDelay:`1.6s`}}>Accesibilidad</text>
          <text className="cw cw-item" x="261" y="666" fontSize="32" fill="#6ee7b7" transform="rotate(-1.5,261,666)" style={{animationDelay:`1.7s`}}>Inclusión</text>
          <text className="cw cw-item" x="48" y="750" fontSize="28" fill="#e2e8f0" transform="rotate(-1.0,48,750)" style={{animationDelay:`1.8s`}}>Efectividad</text>
          <text className="cw cw-item" x="245" y="750" fontSize="36" fill="#fcd34d" transform="rotate(0,245,750)" style={{animationDelay:`1.9s`}}>Calidad</text>
          <text className="cw cw-item" x="48" y="834" fontSize="28" fill="#c4b5fd" transform="rotate(1.0,48,834)" style={{animationDelay:`2.0s`}}>Innovación</text>
          <text className="cw cw-item" x="230" y="834" fontSize="26" fill="#93c5fd" transform="rotate(1.5,230,834)" style={{animationDelay:`2.1s`}}>Proactividad</text>
          <text className="cw cw-item" x="48" y="918" fontSize="32" fill="#f9a8d4" transform="rotate(2.5,48,918)" style={{animationDelay:`2.2s`}}>Servicio</text>
          <text className="cw cw-item" x="216" y="918" fontSize="32" fill="#6ee7b7" transform="rotate(-2.5,216,918)" style={{animationDelay:`2.3s`}}>Atención</text>
          <text className="cw cw-item" x="385" y="918" fontSize="36" fill="#e2e8f0" transform="rotate(-1.5,385,918)" style={{animationDelay:`2.4s`}}>Respeto</text>
          <text className="cw cw-item" x="48" y="1002" fontSize="32" fill="#fcd34d" transform="rotate(-1.0,48,1002)" style={{animationDelay:`2.5s`}}>Solución</text>
          <text className="cw cw-item" x="216" y="1002" fontSize="36" fill="#c4b5fd" transform="rotate(0,216,1002)" style={{animationDelay:`2.6s`}}>Diálogo</text>
          <text className="cw cw-item" x="383" y="1002" fontSize="32" fill="#93c5fd" transform="rotate(1.0,383,1002)" style={{animationDelay:`2.7s`}}>Seguridad</text>
          <text className="cw cw-item" x="48" y="1086" fontSize="32" fill="#f9a8d4" transform="rotate(1.5,48,1086)" style={{animationDelay:`2.8s`}}>Cercanía</text>
          <text className="cw cw-item" x="216" y="1086" fontSize="28" fill="#6ee7b7" transform="rotate(2.5,216,1086)" style={{animationDelay:`2.9s`}}>Simplicidad</text>
          <text className="cw cw-item" x="48" y="1170" fontSize="26" fill="#e2e8f0" transform="rotate(-2.5,48,1170)" style={{animationDelay:`3.0s`}}>Consistencia</text>
          <text className="cw cw-item" x="247" y="1170" fontSize="32" fill="#fcd34d" transform="rotate(-1.5,247,1170)" style={{animationDelay:`3.1s`}}>Humanidad</text>
          <text className="cw cw-item" x="48" y="1254" fontSize="36" fill="#c4b5fd" transform="rotate(-1.0,48,1254)" style={{animationDelay:`3.2s`}}>Calidez</text>
          <text className="cw cw-item" x="214" y="1254" fontSize="32" fill="#93c5fd" transform="rotate(0,214,1254)" style={{animationDelay:`3.3s`}}>Agilidad</text>
          <text className="cw cw-item" x="383" y="1254" fontSize="36" fill="#f9a8d4" transform="rotate(1.0,383,1254)" style={{animationDelay:`3.4s`}}>Cuidado</text>
          <text className="cw cw-item" x="48" y="1338" fontSize="28" fill="#6ee7b7" transform="rotate(1.5,48,1338)" style={{animationDelay:`3.5s`}}>Integridad</text>
          <text className="cw cw-item" x="230" y="1338" fontSize="36" fill="#e2e8f0" transform="rotate(2.5,230,1338)" style={{animationDelay:`3.6s`}}>Fluidez</text>
          <text className="cw cw-item" x="396" y="1338" fontSize="38" fill="#fcd34d" transform="rotate(-2.5,396,1338)" style={{animationDelay:`3.7s`}}>Apoyo</text>
          <text className="cw cw-item" x="48" y="1422" fontSize="26" fill="#c4b5fd" transform="rotate(-1.5,48,1422)" style={{animationDelay:`3.8s`}}>Colaboración</text>
          <text className="cw cw-item" x="247" y="1422" fontSize="38" fill="#93c5fd" transform="rotate(-1.0,247,1422)" style={{animationDelay:`3.9s`}}>Valor</text>
          <text className="cw cw-item" x="380" y="1422" fontSize="36" fill="#f9a8d4" transform="rotate(0,380,1422)" style={{animationDelay:`4.0s`}}>Impacto</text>
          <text className="cw cw-item" x="48" y="1506" fontSize="36" fill="#6ee7b7" transform="rotate(1.0,48,1506)" style={{animationDelay:`4.1s`}}>Escucha</text>
          <text className="cw cw-item" x="214" y="1506" fontSize="32" fill="#e2e8f0" transform="rotate(1.5,214,1506)" style={{animationDelay:`4.2s`}}>Feedback</text>
          <text className="cw cw-item" x="48" y="1590" fontSize="24" fill="#fcd34d" transform="rotate(2.5,48,1590)" style={{animationDelay:`4.3s`}}>Personalización</text>
          <text className="cw cw-item" x="274" y="1590" fontSize="32" fill="#c4b5fd" transform="rotate(-2.5,274,1590)" style={{animationDelay:`4.4s`}}>Autonomía</text>
          <text className="cw cw-item" x="48" y="1674" fontSize="32" fill="#93c5fd" transform="rotate(-1.5,48,1674)" style={{animationDelay:`4.5s`}}>Bienestar</text>
          <text className="cw cw-item" x="234" y="1674" fontSize="28" fill="#f9a8d4" transform="rotate(-1.0,234,1674)" style={{animationDelay:`4.6s`}}>Eficiencia</text>
          <text className="cw cw-item" x="48" y="1758" fontSize="26" fill="#6ee7b7" transform="rotate(0,48,1758)" style={{animationDelay:`4.7s`}}>Entendimiento</text>
          <text className="cw cw-item" x="261" y="1758" fontSize="32" fill="#e2e8f0" transform="rotate(1.0,261,1758)" style={{animationDelay:`4.8s`}}>Vocación</text>
          <text className="cw cw-item" x="48" y="1842" fontSize="36" fill="#fcd34d" transform="rotate(1.5,48,1842)" style={{animationDelay:`4.9s`}}>Armonía</text>
          <text className="cw cw-item" x="214" y="1842" fontSize="32" fill="#c4b5fd" transform="rotate(2.5,214,1842)" style={{animationDelay:`5.0s`}}>Propósito</text>
          <text className="cw cw-item" x="401" y="1842" fontSize="36" fill="#93c5fd" transform="rotate(-2.5,401,1842)" style={{animationDelay:`5.1s`}}>Pasión</text>
        </svg>
        <div className="chalk-caption">
          <p className="chalk-caption-title">Experiencia centrada<br/>en el usuario</p>
        </div>
      </div>
    </div>
  )
}
