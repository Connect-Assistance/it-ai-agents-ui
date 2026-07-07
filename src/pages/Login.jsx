import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle } from '../lib/firebase'

const chalkStyles = `
@import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap');

@keyframes appear {
  0%   { opacity: 0; transform: translateY(6px); }
  100% { opacity: 1; transform: translateY(0px); }
}
@keyframes breathe-1 { 0%,100%{opacity:0.92} 50%{opacity:0.45} }
@keyframes breathe-2 { 0%,100%{opacity:0.82} 50%{opacity:0.38} }
@keyframes breathe-3 { 0%,100%{opacity:0.88} 50%{opacity:0.42} }
@keyframes breathe-4 { 0%,100%{opacity:0.78} 50%{opacity:0.35} }
@keyframes breathe-5 { 0%,100%{opacity:0.86} 50%{opacity:0.40} }
@keyframes breathe-6 { 0%,100%{opacity:0.76} 50%{opacity:0.32} }
@keyframes breathe-7 { 0%,100%{opacity:0.70} 50%{opacity:0.30} }

.cw { font-family: 'Caveat', cursive; opacity: 0; }
.cw1 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 0.3s forwards, breathe-1 6s ease-in-out 2.5s infinite; }
.cw2 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 1.1s forwards, breathe-2 7s ease-in-out 3.3s infinite; }
.cw3 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 1.9s forwards, breathe-3 5.5s ease-in-out 4.1s infinite; }
.cw4 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 2.7s forwards, breathe-4 8s ease-in-out 4.9s infinite; }
.cw5 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 3.5s forwards, breathe-5 6.5s ease-in-out 5.7s infinite; }
.cw6 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 4.3s forwards, breathe-6 7.5s ease-in-out 6.5s infinite; }
.cw7 { animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 5.1s forwards, breathe-7 9s ease-in-out 7.3s infinite; }
`

export default function Login() {
  const [error,   setError]   = useState('')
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
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <style>{chalkStyles}</style>

      {/* Left — form */}
      <div style={{
        flex: 1,
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '0 56px',
      }}>
        <p style={{ fontSize: '11px', fontWeight: 500, color: '#9ca3af', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '24px' }}>
          Connect
        </p>
        <h1 style={{ fontSize: '24px', fontWeight: 500, color: '#09090b', letterSpacing: '-0.02em', margin: '0 0 8px' }}>
          AI Agents Portal
        </h1>
        <p style={{ fontSize: '14px', color: '#71717a', margin: '0 0 36px' }}>
          Observabilidad de AI Agents
        </p>

        {error && (
          <div style={{ marginBottom: '20px', padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', fontSize: '14px', color: '#dc2626' }}>
            {error}
          </div>
        )}

        <button
          onClick={handleLogin}
          disabled={loading}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            width: '100%',
            maxWidth: '320px',
            padding: '11px 16px',
            border: '1px solid #e4e4e7',
            borderRadius: '10px',
            background: '#fff',
            fontSize: '14px',
            color: '#09090b',
            fontWeight: 500,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.6 : 1,
          }}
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

      {/* Right — animated chalkboard */}
      <div style={{
        width: '420px',
        background: '#161625',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        padding: '40px 36px',
      }}
        className="login-right-panel"
      >
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 420 100%"
          preserveAspectRatio="xMidYMid slice"
          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
          aria-hidden="true"
        >
          {[80, 148, 216, 284, 352, 420, 488].map(y => (
            <line key={y} x1="0" y1={y} x2="420" y2={y} stroke="#fff" strokeWidth="0.3" opacity="0.04"/>
          ))}

          <text className="cw cw1" x="32" y="72"  fontSize="30" fill="#e2e8f0" transform="rotate(-2,32,72)">Empatía</text>
          <text className="cw cw2" x="44" y="140" fontSize="24" fill="#93c5fd" transform="rotate(1.5,44,140)">Escucha activa</text>
          <text className="cw cw3" x="28" y="208" fontSize="32" fill="#f9a8d4" transform="rotate(-1,28,208)">Confianza</text>
          <text className="cw cw4" x="48" y="276" fontSize="26" fill="#6ee7b7" transform="rotate(2,48,276)">Claridad</text>
          <text className="cw cw5" x="34" y="344" fontSize="29" fill="#e2e8f0" transform="rotate(-1.5,34,344)">Resolución</text>
          <text className="cw cw6" x="40" y="412" fontSize="25" fill="#fcd34d" transform="rotate(1,40,412)">Conexión humana</text>
          <text className="cw cw7" x="36" y="476" fontSize="24" fill="#c4b5fd" transform="rotate(-2.5,36,476)">Experiencia</text>
        </svg>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <p style={{ fontSize: '17px', fontWeight: 500, color: '#c8c8e0', letterSpacing: '-0.01em', lineHeight: 1.4, margin: 0 }}>
            Experiencia centrada<br />en el usuario
          </p>
        </div>
      </div>
    </div>
  )
}
