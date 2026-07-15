import { NavLink, useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useSession, canAccessPage } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme.jsx'
import { signOut } from 'firebase/auth'
import { auth } from '../lib/firebase'
import {
  LayoutDashboard, MessageSquare, BarChart2,
  FileText, Bot, Phone, Settings, LogOut, Radio,
  Moon, Sun, Globe, ChevronDown
} from 'lucide-react'

const NAV = [
  { to: '/',              icon: LayoutDashboard, label: { es: 'Dashboard',       en: 'Dashboard'      }, page: 'dashboard'     },
  { to: '/rta',           icon: Radio,           label: { es: 'Monitor RTA',     en: 'RTA Monitor'    }, page: 'rta'           },
  { to: '/conversations', icon: MessageSquare,   label: { es: 'Conversaciones',  en: 'Conversations'  }, page: 'conversations' },
  { to: '/metrics',       icon: BarChart2,       label: { es: 'Métricas',        en: 'Metrics'        }, page: 'metrics'       },
  { to: '/transcripts',   icon: FileText,        label: { es: 'Transcripciones', en: 'Transcripts'    }, page: 'transcripts'   },
  { to: '/agents',        icon: Bot,             label: { es: 'Agentes',         en: 'Agents'         }, page: 'agents'        },
  { to: '/outbound',      icon: Phone,           label: { es: 'Llamadas',        en: 'Calls'          }, page: 'calls'         },
  { to: '/settings',      icon: Settings,        label: { es: 'Configuración',   en: 'Settings'       }, page: 'settings'      },
]

export default function Layout({ children }) {
  const { user }                  = useAuth()
  const { session }               = useSession()
  const { theme, toggleTheme, lang, toggleLang } = useTheme()
  const navigate                  = useNavigate()
  const [menuOpen, setMenuOpen]   = useState(false)
  const menuRef                   = useRef(null)

  async function handleSignOut() {
    await signOut(auth)
    navigate('/login')
  }

  // Cerrar el menú si se hace click fuera
  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const isDark = theme === 'dark'

  // Filtrar nav según permisos del session
  const visibleNav = NAV.filter(item =>
    !session || canAccessPage(session, item.page)
  )

  const isDark = theme === 'dark'

  return (
    <div style={{ display: 'flex', height: '100vh', background: 'var(--surface-0)', overflow: 'hidden' }}>

      {/* Sidebar */}
      <aside style={{
        width: 224, flexShrink: 0, display: 'flex', flexDirection: 'column',
        background: 'var(--surface-2)', borderRight: '0.5px solid var(--border)',
      }}>
        {/* Logo */}
        <div style={{ height: 56, display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: '0.5px solid var(--border)' }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>Connect AI Agents</span>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '10px 8px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {visibleNav.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '6px 10px', borderRadius: 6, fontSize: 13,
                textDecoration: 'none', transition: 'background .1s',
                background: isActive ? 'var(--surface-1)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: isActive ? 500 : 400,
              })}
            >
              <Icon size={15} strokeWidth={1.75} />
              {label[lang]}
            </NavLink>
          ))}
        </nav>

        {/* User — con menú popover */}
        <div style={{ padding: 12, borderTop: '0.5px solid var(--border)', position: 'relative' }} ref={menuRef}>
          <button
            onClick={() => setMenuOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, width: '100%',
              padding: '6px 8px', borderRadius: 6, cursor: 'pointer',
              background: menuOpen ? 'var(--surface-1)' : 'transparent',
              border: 'none', textAlign: 'left', transition: 'background .1s',
            }}
          >
            <img
              src={user?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.displayName || 'U')}&size=28`}
              alt={user?.displayName}
              style={{ width: 24, height: 24, borderRadius: '50%', flexShrink: 0 }}
            />
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {session?.user?.name || user?.displayName}
              </span>
              {session?.user?.role && (
                <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                  {session.user.role}
                </span>
              )}
            </div>
            <ChevronDown size={12} style={{ color: 'var(--text-muted)', flexShrink: 0, transform: menuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>

          {/* Menú popover */}
          {menuOpen && (
            <div style={{
              position: 'absolute', bottom: '100%', left: 12, right: 12, marginBottom: 4,
              background: 'var(--surface-2)', border: '0.5px solid var(--border)',
              borderRadius: 10, overflow: 'hidden', zIndex: 50,
            }}>
              {/* Tema */}
              <button
                onClick={() => { toggleTheme(); setMenuOpen(false) }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', fontSize: 12, color: 'var(--text-secondary)', background: 'none', border: 'none', cursor: 'pointer', borderBottom: '0.5px solid var(--border)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-1)'}
                onMouseLeave={e => e.currentTarget.style.background = 'none'}
              >
                {isDark ? <Sun size={14} /> : <Moon size={14} />}
                {isDark
                  ? (lang === 'es' ? 'Cambiar a tema claro' : 'Switch to light mode')
                  : (lang === 'es' ? 'Cambiar a tema oscuro' : 'Switch to dark mode')
                }
              </button>

              {/* Idioma */}
              <button
                onClick={() => { toggleLang(); setMenuOpen(false) }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', fontSize: 12, color: 'var(--text-secondary)', background: 'none', border: 'none', cursor: 'pointer', borderBottom: '0.5px solid var(--border)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-1)'}
                onMouseLeave={e => e.currentTarget.style.background = 'none'}
              >
                <Globe size={14} />
                {lang === 'es' ? 'Switch to English' : 'Cambiar a Español'}
              </button>

              {/* Cerrar sesión */}
              <button
                onClick={() => { handleSignOut(); setMenuOpen(false) }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', fontSize: 12, color: 'var(--text-danger)', background: 'none', border: 'none', cursor: 'pointer' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-1)'}
                onMouseLeave={e => e.currentTarget.style.background = 'none'}
              >
                <LogOut size={14} />
                {lang === 'es' ? 'Cerrar sesión' : 'Sign out'}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, overflowY: 'auto', background: '#f5f5f3' }}>
        {children}
      </main>
    </div>
  )
}
