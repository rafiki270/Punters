import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './admin/App.tsx'
import { Player } from './player/Player.tsx'

// One address for TVs, everything else is the admin.
const isTv = location.pathname === '/tv' || location.pathname.startsWith('/tv/')

createRoot(document.getElementById('root')!).render(<StrictMode>{isTv ? <Player /> : <App />}</StrictMode>)
