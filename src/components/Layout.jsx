import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { signOut } from 'firebase/auth'
import { auth } from '../lib/firebase'
import {
  LayoutDashboard, MessageSquare, BarChart2,
  FileText, Bot, Phone, Settings, LogOut, Radio
} from 'lucide-react'

const NAV = [
  { to: '/',             icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/rta',          icon: Radio,           label: 'Monitor RTA' },
  { to: '/conversations',icon: MessageSquare,   label: 'Conversaciones' },
  { to: '/metrics',      icon: BarChart2,       label: 'Métricas' },
  { to: '/transcripts',  icon: FileText,        label: 'Transcripciones' },
  { to: '/agents',       icon: Bot,             label: 'Agentes' },
  { to: '/outbound',     icon: Phone,           label: 'Llamadas' },
  { to: '/settings',     icon: Settings,        label: 'Configuración' },
]

export default function Layout({ children }) {
  const { user } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut(auth)
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-white overflow-hidden">
      {/* Sidebar */}
      <aside className="w-56 border-r border-gray-100 flex flex-col flex-shrink-0">
        {/* Logo */}
        <div className="h-14 flex items-center px-4 border-b border-gray-100">
          <span className="text-sm font-semibold text-gray-900 tracking-tight">Connect AI Agents</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  isActive
                    ? 'bg-gray-100 text-gray-900 font-medium'
                    : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                }`
              }
            >
              <Icon size={15} strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User */}
        <div className="p-3 border-t border-gray-100">
          <div className="flex items-center gap-2 px-1 mb-1">
            <img
              src={user?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.displayName || 'U')}&size=28`}
              alt={user?.displayName}
              className="w-6 h-6 rounded-full"
            />
            <span className="text-xs text-gray-600 truncate flex-1">{user?.displayName}</span>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-2 px-2 py-1.5 w-full text-xs text-gray-400 hover:text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
          >
            <LogOut size={13} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto bg-gray-50">
        {children}
      </main>
    </div>
  )
}
