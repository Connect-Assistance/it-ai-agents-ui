import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle } from '../lib/firebase'

const chalkStyles = `
@import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap');
@keyframes appear {
  0%   { opacity: 0; transform: translateY(8px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes b1 { 0%,100%{opacity:.92} 50%{opacity:.42} }
@keyframes b2 { 0%,100%{opacity:.82} 50%{opacity:.36} }
@keyframes b3 { 0%,100%{opacity:.88} 50%{opacity:.40} }
@keyframes b4 { 0%,100%{opacity:.78} 50%{opacity:.32} }
@keyframes b5 { 0%,100%{opacity:.86} 50%{opacity:.38} }
@keyframes b6 { 0%,100%{opacity:.76} 50%{opacity:.30} }
@keyframes b7 { 0%,100%{opacity:.70} 50%{opacity:.28} }
.cw { font-family:'Caveat',cursive; opacity:0; }
.cw1 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) .3s forwards, b1 6s ease-in-out 2.5s infinite; }
.cw2 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 1.1s forwards, b2 7s ease-in-out 3.3s infinite; }
.cw3 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 1.9s forwards, b3 5.5s ease-in-out 4.1s infinite; }
.cw4 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 2.7s forwards, b4 8s ease-in-out 4.9s infinite; }
.cw5 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 3.5s forwards, b5 6.5s ease-in-out 5.7s infinite; }
.cw6 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 4.3s forwards, b6 7.5s ease-in-out 6.5s infinite; }
.cw7 { animation: appear 2.2s cubic-bezier(.16,1,.3,1) 5.1s forwards, b7 9s ease-in-out 7.3s infinite; }
.login-right { display: none; }
@media (min-width: 768px) { .login-right { display: flex; } }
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
    <div style={{ display:'flex', minHeight:'100vh', fontFamily:'-apple-system,BlinkMacSystemFont,"Inter",sans-serif' }}>
      <style>{chalkStyles}</style>

      {/* Left */}
      <div style={{ flex:1, background:'#fff', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <div style={{ width:'100%', maxWidth:'360px', padding:'0 24px' }}>
          <p style={{ fontSize:'11px', fontWeight:500, color:'#a1a1aa', letterSpacing:'0.1em', textTransform:'uppercase', margin:'0 0 28px' }}>
            Connect
          </p>
          <h1 style={{ fontSize:'26px', fontWeight:500, color:'#09090b', letterSpacing:'-0.02em', margin:'0 0 8px', lineHeight:1.2 }}>
            AI Agents Portal
          </h1>
          <p style={{ fontSize:'14px', color:'#71717a', margin:'0 0 40px', lineHeight:1.5 }}>
            Observabilidad de AI Agents
          </p>

          {error && (
            <div style={{ marginBottom:'16px', padding:'10px 14px', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:'8px', fontSize:'13px', color:'#dc2626' }}>
              {error}
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={loading}
            style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:'10px', width:'100%', padding:'11px 16px', border:'1px solid #e4e4e7', borderRadius:'10px', background:'#fff', fontSize:'14px', color:'#09090b', fontWeight:500, cursor:loading?'not-allowed':'pointer', opacity:loading?0.6:1, transition:'background 0.15s' }}
          >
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

      {/* Right */}
      <div className="login-right" style={{ width:'480px', background:'#161625', position:'relative', overflow:'hidden', flexDirection:'column', justifyContent:'flex-end', padding:'44px 40px' }}>
        <svg width="480" height="100%" viewBox="0 0 480 800" preserveAspectRatio="xMidYMid slice" style={{ position:'absolute', top:0, left:0, width:'100%', height:'100%' }} aria-hidden="true">
          {[90,180,270,360,450,540,630,720].map(y => (
            <line key={y} x1="0" y1={y} x2="480" y2={y} stroke="#fff" strokeWidth="0.3" opacity="0.04"/>
          ))}
          <text className="cw cw1" x="36" y="82"  fontSize="34" fill="#e2e8f0" transform="rotate(-2,36,82)">Empatía</text>
          <text className="cw cw2" x="48" y="172" fontSize="27" fill="#93c5fd" transform="rotate(1.5,48,172)">Escucha activa</text>
          <text className="cw cw3" x="30" y="262" fontSize="36" fill="#f9a8d4" transform="rotate(-1,30,262)">Confianza</text>
          <text className="cw cw4" x="52" y="352" fontSize="30" fill="#6ee7b7" transform="rotate(2,52,352)">Claridad</text>
          <text className="cw cw5" x="38" y="442" fontSize="33" fill="#e2e8f0" transform="rotate(-1.5,38,442)">Resolución</text>
          <text className="cw cw6" x="44" y="532" fontSize="28" fill="#fcd34d" transform="rotate(1,44,532)">Conexión humana</text>
          <text className="cw cw7" x="40" y="622" fontSize="30" fill="#c4b5fd" transform="rotate(-2.5,40,622)">Experiencia</text>
        </svg>

        <div style={{ position:'relative', zIndex:2 }}>
          <p style={{ fontSize:'18px', fontWeight:500, color:'#c8c8e0', letterSpacing:'-0.01em', lineHeight:1.4, margin:0 }}>
            Experiencia centrada<br/>en el usuario
          </p>
        </div>
      </div>
    </div>
  )
}
