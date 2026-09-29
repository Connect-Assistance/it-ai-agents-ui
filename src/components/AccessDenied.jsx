import { signOut } from 'firebase/auth'
import { auth } from '../lib/firebase'
import BrandMark from './BrandMark'

// Pantalla para quien inicia sesión pero no tiene acceso (sin rol, sin agentes o error al validar).
export default function AccessDenied({ email, reason }) {
  const messages = {
    no_role:   'Tu cuenta no tiene acceso a este panel. Pide acceso al equipo de TI.',
    no_agents: 'Tienes acceso al panel, pero todavía no tienes agentes asignados. Pide al equipo de TI que te asigne uno.',
    error:     'No se pudo validar tu acceso. Revisa tu conexión y vuelve a intentarlo.',
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--surface-0)', padding: 24 }}>
      <div style={{ maxWidth: 380, width: '100%' }}>
        <BrandMark size={40} adaptive />
        <h1 style={{ fontSize: 20, fontWeight: 500, color: 'var(--text-primary)', margin: '20px 0 8px' }}>
          {reason === 'error' ? 'No se pudo validar tu acceso' : 'Sin acceso'}
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.5, margin: '0 0 6px' }}>{messages[reason]}</p>
        {email && <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 24px' }}>Cuenta: {email}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          {reason === 'error' && (
            <button onClick={() => window.location.reload()} style={btn}>Reintentar</button>
          )}
          <button onClick={() => signOut(auth)} style={btn}>Cambiar de cuenta</button>
        </div>
      </div>
    </div>
  )
}

const btn = {
  padding: '8px 14px', fontSize: 13, borderRadius: 8, cursor: 'pointer',
  border: '0.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--text-primary)',
}
