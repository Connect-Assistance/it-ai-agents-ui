import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme.jsx'
import { useAgent } from '../hooks/useAgent'
import BrandMark from './BrandMark'
import TopProgress from './TopProgress'
import { ROUTE_PAGE, canAccess } from '../lib/rbac'
import { signOut } from 'firebase/auth'
import { auth } from '../lib/firebase'
import {
  LayoutDashboard, MessageSquare, BarChart2,
  FileText, Bot, Phone, Settings, LogOut, Radio,
  Moon, Sun, Globe, ChevronDown, Menu, X, Lightbulb, PlusCircle, ClipboardCheck
} from 'lucide-react'

const NAV = [
  { to: '/',              icon: LayoutDashboard, label: { es: 'Dashboard',       en: 'Dashboard'      } },
  { to: '/rta',           icon: Radio,           label: { es: 'Monitor RTA',     en: 'RTA Monitor'    } },
  { to: '/conversations', icon: MessageSquare,   label: { es: 'Conversaciones',  en: 'Conversations'  } },
  { to: '/metrics',       icon: BarChart2,       label: { es: 'Métricas',        en: 'Metrics'        } },
  { to: '/insights',      icon: Lightbulb,       label: { es: 'Insights',        en: 'Insights'       }, requires: 'insights' },
  { to: '/audit',         icon: ClipboardCheck,  label: { es: 'Auditoría',       en: 'Audit'          }, adminOnly: true },
  // Ocultas temporalmente — descomentar cuando estén listas
  // { to: '/transcripts',   icon: FileText,        label: { es: 'Transcripciones', en: 'Transcripts'    } },
  // { to: '/agents',        icon: Bot,             label: { es: 'Agentes',         en: 'Agents'         } },
  // { to: '/outbound',      icon: Phone,           label: { es: 'Llamadas',        en: 'Calls'          } },
  // { to: '/settings',      icon: Settings,        label: { es: 'Configuración',   en: 'Settings'       } },
  // Solo admin — gated por RBAC (create_agent:view)
  { to: '/create-agent',  icon: PlusCircle,      label: { es: 'Crear agente',    en: 'Create agent'   }, adminOnly: true },
]

export default function Layout({ children }) {
  const { user, access }          = useAuth()
  const { theme, toggleTheme, lang, toggleLang } = useTheme()
  const { selectedAgent, setSelectedAgent, agents } = useAgent()
  const navigate                  = useNavigate()
  const location                  = useLocation()
  const [menuOpen, setMenuOpen]   = useState(false)
  const [agentOpen, setAgentOpen] = useState(false)
  // Móvil: el menú lateral se convierte en un panel deslizable
  const [navOpen, setNavOpen]     = useState(false)
  const menuRef                   = useRef(null)
  const agentRef                  = useRef(null)

  async function handleSignOut() {
    await signOut(auth)
    navigate('/login')
  }

  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
      if (agentRef.current && !agentRef.current.contains(e.target)) setAgentOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  useEffect(() => {
    if (!navOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setNavOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navOpen])

  const nav = NAV.filter(n =>
    canAccess(access, ROUTE_PAGE[n.to]) &&
    (!n.requires || selectedAgent?.[n.requires]) &&
    (!n.adminOnly || access?.role === 'admin')
  )

  const isDark = theme === 'dark'
  const currentLabel = NAV.find(n => n.to === location.pathname)?.label[lang]
    || NAV.find(n => n.to !== '/' && location.pathname.startsWith(n.to))?.label[lang]
    || 'Connect AI Agents'

  return (
    <div className="app-shell" style={{ display: 'flex', height: '100vh', background: 'var(--surface-0)', overflow: 'hidden' }}>
      <TopProgress />

      {/* Barra superior — solo visible en móvil (ver responsive.css) */}
      <header className="app-topbar">
        <button className="app-topbar-btn" onClick={() => setNavOpen(true)} aria-label={lang === 'es' ? 'Abrir menú' : 'Open menu'} aria-expanded={navOpen}>
          <Menu size={20} />
        </button>
        <div className="app-topbar-title">
          <span className="app-topbar-page">{currentLabel}</span>
          <span className="app-topbar-agent">
            <span className="app-topbar-dot" />{selectedAgent.name} — {selectedAgent.country}
          </span>
        </div>
      </header>

      {/* Fondo oscuro detrás del panel en móvil */}
      {navOpen && <div className="app-backdrop" onClick={() => setNavOpen(false)} />}

      {/* Sidebar */}
      <aside className={`app-sidebar ${navOpen ? 'app-sidebar--open' : ''}`} style={{
        width: 224, flexShrink: 0, display: 'flex', flexDirection: 'column',
        background: 'var(--surface-2)', borderRight: '0.5px solid var(--border)',
      }}>
        {/* Logo */}
        <div style={{ height: 56, display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: '0.5px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <BrandMark size={28} adaptive />
            <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text-primary)', whiteSpace: 'nowrap', lineHeight: 1.1 }}>
              Connect <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>AI Agents</span>
            </span>
          </div>
          <button className="app-sidebar-close" onClick={() => setNavOpen(false)} aria-label={lang === 'es' ? 'Cerrar menú' : 'Close menu'}>
            <X size={18} />
          </button>
        </div>

        {/* Agent selector */}
        <div style={{ padding: '10px 8px', borderBottom: '0.5px solid var(--border)' }} ref={agentRef}>
          <button
            onClick={() => setAgentOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, width: '100%',
              padding: '6px 10px', borderRadius: 6, cursor: 'pointer',
              background: agentOpen ? 'var(--surface-1)' : 'var(--surface-0)',
              border: '0.5px solid var(--border)', textAlign: 'left',
            }}
          >
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a', flexShrink: 0 }} />
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: 0, lineHeight: 1.3 }}>{selectedAgent.client}</p>
              <p style={{ fontSize: 12, color: 'var(--text-primary)', margin: 0, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedAgent.name} — {selectedAgent.country}</p>
            </div>
            <ChevronDown size={11} style={{ color: 'var(--text-muted)', flexShrink: 0, transform: agentOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>

          {agentOpen && (
            <div style={{
              marginTop: 4,
              background: 'var(--surface-2)', border: '0.5px solid var(--border)',
              borderRadius: 8, overflow: 'hidden', zIndex: 50,
              boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            }}>
              {agents.map(agent => (
                <button
                  key={agent.elevenlabs_agent_id || agent.id}
                  onClick={() => { setSelectedAgent(agent); setAgentOpen(false); setNavOpen(false) }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '9px 12px', fontSize: 12, textAlign: 'left',
                    background: selectedAgent.name === agent.name ? 'var(--surface-1)' : 'none',
                    border: 'none', cursor: 'pointer', borderBottom: '0.5px solid var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-1)'}
                  onMouseLeave={e => e.currentTarget.style.background = selectedAgent.name === agent.name ? 'var(--surface-1)' : 'none'}
                >
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a', flexShrink: 0 }} />
                  <div>
                    <p style={{ margin: 0, fontWeight: 500, color: 'var(--text-primary)', fontSize: 12 }}>{agent.name}</p>
                    <p style={{ margin: 0, fontSize: 10, color: 'var(--text-muted)' }}>{agent.label}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '10px 8px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {nav.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setNavOpen(false)}
              className="app-nav-link"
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
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.displayName}
            </span>
            <ChevronDown size={12} style={{ color: 'var(--text-muted)', flexShrink: 0, transform: menuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>

          {/* Menú popover */}
          {menuOpen && (
            <div style={{
              position: 'absolute', bottom: '100%', left: 12, right: 12, marginBottom: 4,
              background: 'var(--surface-2)', border: '0.5px solid var(--border)',
              borderRadius: 10, overflow: 'hidden', zIndex: 50,
            }}>
              {/* Versión */}
              <div style={{ padding: '8px 12px', borderBottom: '0.5px solid var(--border)' }}>
                <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: 0 }}>
                  Connect AI Agents · v{__APP_VERSION__}
                </p>
              </div>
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
      <main className="app-main" style={{ flex: 1, overflowY: 'auto', background: '#f5f5f3' }}>
        {children}
      </main>
    </div>
  )
}
