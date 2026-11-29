import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { applyTheme } from './themes/applyTheme.js'
import './themes/tokens.css'
import './styles.css'

// Motyw jak w mode_1: PHP wstrzykuje tokeny w index.php, a tutaj ustawiamy je tez w dev (Vite).
const cfg = window.__VTT2__ || {}
applyTheme(cfg.colorTemplate || import.meta.env.VITE_COLOR_TEMPLATE || undefined)

createRoot(document.getElementById('root')).render(<App />)
