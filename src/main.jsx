import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App.jsx'
import './index.css'
import './responsive.css'

// Agregado para portar la sección de Métricas de CPA (agentbox), que usa
// @tanstack/react-query para todas sus llamadas — el resto de la app sigue
// usando fetch directo con useState/useEffect, sin cambios.
const queryClient = new QueryClient()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
)
