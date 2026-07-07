import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle } from '../lib/firebase'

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
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="flex w-full max-w-3xl rounded-2xl overflow-hidden border border-gray-200" style={{ height: '480px' }}>

        {/* Left — form */}
        <div className="flex-1 bg-white flex flex-col justify-center px-14 py-14">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-6">Connect</p>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-2">AI Agents Portal</h1>
          <p className="text-sm text-gray-500 mb-9">Observabilidad de AI Agents</p>

          {error && (
            <div className="mb-5 px-3 py-2.5 bg-red-50 border border-red-100 rounded-lg text-sm text-red-600">
              {error}
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={loading}
            className="flex items-center justify-center gap-3 w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50"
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
        <div className="w-80 relative overflow-hidden" style={{ background: '#161625' }}>
          <style>{`
            @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap');
            @keyframes appear {
              0%   { opacity: 0; transform: translateY(6px) rotate(var(--r)); }
              100% { opacity: var(--op); transform: translateY(0px) rotate(var(--r)); }
            }
            @keyframes breathe {
              0%,100% { opacity: var(--op); }
              50%      { opacity: calc(var(--op) * 0.55); }
            }
            .chalk-word { font-family: 'Caveat', cursive; }
            .cw1 { --r:-2deg;   --op:0.92; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 0.3s both, breathe 6s ease-in-out 2.5s infinite; }
            .cw2 { --r: 1.5deg; --op:0.82; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 1.1s both, breathe 7s ease-in-out 3.3s infinite; }
            .cw3 { --r:-1deg;   --op:0.88; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 1.9s both, breathe 5.5s ease-in-out 4.1s infinite; }
            .cw4 { --r: 2deg;   --op:0.78; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 2.7s both, breathe 8s ease-in-out 4.9s infinite; }
            .cw5 { --r:-1.5deg; --op:0.86; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 3.5s both, breathe 6.5s ease-in-out 5.7s infinite; }
            .cw6 { --r: 1deg;   --op:0.76; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 4.3s both, breathe 7.5s ease-in-out 6.5s infinite; }
            .cw7 { --r:-2.5deg; --op:0.70; animation: appear 2.2s cubic-bezier(0.16,1,0.3,1) 5.1s both, breathe 9s ease-in-out 7.3s infinite; }
          `}</style>

          <svg width="100%" height="100%" viewBox="0 0 320 480" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', top: 0, left: 0 }} aria-hidden="true">
            {[80,140,200,260,320,380].map(y => (
              <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="#fff" strokeWidth="0.3" opacity="0.035"/>
            ))}
            <text className="chalk-word cw1" x="28" y="74"  fontSize="28" fill="#e2e8f0" transform="rotate(-2,28,74)"    style={{opacity:0}}>Empatía</text>
            <text className="chalk-word cw2" x="38" y="134" fontSize="23" fill="#93c5fd" transform="rotate(1.5,38,134)"  style={{opacity:0}}>Escucha activa</text>
            <text className="chalk-word cw3" x="24" y="194" fontSize="30" fill="#f9a8d4" transform="rotate(-1,24,194)"   style={{opacity:0}}>Confianza</text>
            <text className="chalk-word cw4" x="44" y="254" fontSize="24" fill="#6ee7b7" transform="rotate(2,44,254)"    style={{opacity:0}}>Claridad</text>
            <text className="chalk-word cw5" x="30" y="314" fontSize="27" fill="#e2e8f0" transform="rotate(-1.5,30,314)" style={{opacity:0}}>Resolución</text>
            <text className="chalk-word cw6" x="36" y="374" fontSize="24" fill="#fcd34d" transform="rotate(1,36,374)"    style={{opacity:0}}>Conexión humana</text>
            <text className="chalk-word cw7" x="32" y="430" fontSize="22" fill="#c4b5fd" transform="rotate(-2.5,32,430)" style={{opacity:0}}>Experiencia</text>
          </svg>

          <div style={{ position: 'absolute', bottom: '32px', left: '28px', right: '28px', zIndex: 2 }}>
            <p style={{ fontSize: '17px', fontWeight: 500, color: '#c8c8e0', letterSpacing: '-0.01em', lineHeight: 1.4 }}>
              Experiencia centrada<br />en el usuario
            </p>
          </div>
        </div>

      </div>
    </div>
  )
}
