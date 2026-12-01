import sdkSource from '../../sdk/vtt-sdk.js?raw'

const BASE_CSS = `
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0;height:100%}
body{
  background:linear-gradient(180deg,rgba(var(--panel-rgb),0.45) 0%,rgba(var(--bg-deep-rgb),0.96) 100%);
  color:var(--text);
  font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;
  padding:10px;
  overflow:auto;
  -webkit-font-smoothing:antialiased;
}
input,select,textarea,button{
  font:inherit;
  color:inherit;
  background:rgba(var(--bg-deep-rgb),0.72);
  border:1px solid rgba(var(--border-strong-rgb),0.45);
  border-radius:7px;
  padding:5px 9px;
  transition:background .16s ease,border-color .16s ease,box-shadow .16s ease,color .16s ease;
}
input[type=checkbox]{padding:0;accent-color:var(--accent)}
input:focus,select:focus,textarea:focus{
  outline:none;
  border-color:rgba(var(--accent-rgb),0.75);
  box-shadow:0 0 0 2px rgba(var(--accent-rgb),0.16);
}
button{
  cursor:pointer;
  background:linear-gradient(180deg,rgba(var(--panel2-rgb),0.84) 0%,rgba(var(--panel-rgb),0.94) 100%);
  border:1px solid rgba(var(--text-strong-rgb),0.11);
  box-shadow:inset 0 1px 0 rgba(255,255,255,0.05),0 1px 2px rgba(0,0,0,0.24);
}
button:hover:not(:disabled){
  background:linear-gradient(180deg,rgba(var(--panel2-rgb),1) 0%,rgba(var(--panel-alt-rgb),1) 100%);
  border-color:rgba(var(--accent-rgb),0.65);
  box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 2px 8px rgba(var(--accent-rgb),0.14);
}
button:disabled,input:disabled,select:disabled,textarea:disabled{opacity:.55;cursor:not-allowed}
a{color:var(--accent)}
::-webkit-scrollbar{width:7px;height:7px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:rgba(var(--scrollbar-rgb),0.28);border-radius:999px}
::-webkit-scrollbar-thumb:hover{background:rgba(var(--scrollbar-rgb),0.52)}
::-webkit-scrollbar-corner{background:transparent}
`

// Zmienne widgetu (--bg, --panel, ...) budowane z biezacego motywu (tokeny --color-* na <html>).
// Pierwsze 10 to publiczne API dla autorow widgetow; kolejne to pomocnicze tokeny pod gradienty i przezroczystosci.
const THEME_MAP = [
  ['--bg', '--color-bg', '#1a1a2e'],
  ['--panel', '--color-panel', '#16213e'],
  ['--panel2', '--color-panel-elevated', '#2a3a5c'],
  ['--text', '--color-text', '#eeeeee'],
  ['--dim', '--color-text-dim', '#888888'],
  ['--accent', '--color-accent', '#e94560'],
  ['--accent-text', '--color-text-strong', '#ffffff'],
  ['--border', '--color-border-strong', '#3d5a80'],
  ['--danger', '--color-danger', '#ef4444'],
  ['--ok', '--color-success-strong', '#22c55e'],
  ['--bg-deep', '--color-bg-deep', '#0d0d1a'],
  ['--bg-deeper', '--color-bg-deeper', '#0a0a14'],
  ['--panel-alt', '--color-panel-alt', '#1a2a4a'],
  ['--panel-input', '--color-panel-input', '#1f2940'],
  ['--accent-hover', '--color-accent-hover', '#ff6b6b'],
  ['--bg-rgb', '--color-bg-rgb', '26, 26, 46'],
  ['--bg-deep-rgb', '--color-bg-deep-rgb', '13, 13, 26'],
  ['--panel-rgb', '--color-panel-rgb', '22, 33, 62'],
  ['--panel-alt-rgb', '--color-panel-alt-rgb', '26, 42, 74'],
  ['--panel2-rgb', '--color-panel-elevated-rgb', '42, 58, 92'],
  ['--panel-input-rgb', '--color-panel-input-rgb', '31, 41, 64'],
  ['--border-rgb', '--color-border-rgb', '15, 52, 96'],
  ['--border-strong-rgb', '--color-border-strong-rgb', '61, 90, 128'],
  ['--accent-rgb', '--color-accent-rgb', '233, 69, 96'],
  ['--accent-hover-rgb', '--color-accent-hover-rgb', '255, 107, 107'],
  ['--text-rgb', '--color-text-rgb', '238, 238, 238'],
  ['--text-strong-rgb', '--color-text-strong-rgb', '255, 255, 255'],
  ['--ok-rgb', '--color-success-strong-rgb', '34, 197, 94'],
  ['--danger-rgb', '--color-danger-rgb', '239, 68, 68'],
  ['--scrollbar-rgb', '--color-scrollbar-rgb', '173, 221, 255'],
]

function themeCss() {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null
  const decl = THEME_MAP.map(([name, token, fallback]) => {
    const v = cs ? cs.getPropertyValue(token).trim() : ''
    return `${name}:${v || fallback}`
  }).join(';')
  return `:root{${decl};color-scheme:dark}`
}

/** Wstrzykuje SDK i bazowy CSS do HTML widgetu. Widget dziala potem w iframe z sandbox="allow-scripts". */
export function buildSrcdoc(html, baseHref) {
  const inject =
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    (baseHref ? `<base href="${baseHref}">` : '') +
    `<style id="vtt-base">${themeCss()}${BASE_CSS}</style>` +
    `<script id="vtt-sdk">${sdkSource.replace(/<\/script/gi, '<\\/script')}</script>`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + inject)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${inject}</head>`)
  return `<!DOCTYPE html><html><head>${inject}</head><body>${html}</body></html>`
}

export const FRAME_CSP =
  "default-src 'none'; img-src * data: blob:; media-src * data: blob:; font-src * data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
