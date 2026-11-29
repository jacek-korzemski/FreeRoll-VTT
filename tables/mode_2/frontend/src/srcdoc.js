import sdkSource from '../../sdk/vtt-sdk.js?raw'

const BASE_CSS = `
:root{--bg:#1b1d24;--panel:#262a35;--panel2:#2f3441;--text:#e8e8ec;--dim:#9aa0ad;--accent:#e0b050;--accent-text:#1a1305;--border:#3a3f4d;--danger:#d05555;--ok:#58b86a}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0;height:100%}
body{background:var(--bg);color:var(--text);font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;padding:8px;overflow:auto}
input,select,textarea,button{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--border);border-radius:4px;padding:3px 6px}
input[type=checkbox]{padding:0}
button{cursor:pointer}
button:hover:not(:disabled){background:var(--panel2);border-color:var(--accent)}
button:disabled,input:disabled,select:disabled,textarea:disabled{opacity:.6;cursor:not-allowed}
a{color:var(--accent)}
::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:var(--border);border-radius:5px}::-webkit-scrollbar-corner{background:transparent}
`

/** Wstrzykuje SDK i bazowy CSS do HTML widgetu. Widget dziala potem w iframe z sandbox="allow-scripts". */
export function buildSrcdoc(html, baseHref) {
  const inject =
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    (baseHref ? `<base href="${baseHref}">` : '') +
    `<style id="vtt-base">${BASE_CSS}</style>` +
    `<script id="vtt-sdk">${sdkSource.replace(/<\/script/gi, '<\\/script')}</script>`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + inject)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${inject}</head>`)
  return `<!DOCTYPE html><html><head>${inject}</head><body>${html}</body></html>`
}

export const FRAME_CSP =
  "default-src 'none'; img-src * data: blob:; media-src * data: blob:; font-src * data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
