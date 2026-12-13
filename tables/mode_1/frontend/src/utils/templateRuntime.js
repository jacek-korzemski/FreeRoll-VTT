/**
 * Template runtime: per-instance scoped CSS + sandboxed JS for note templates.
 *
 * Three call sites (NoteEditor, TokenNoteEditor, TemplateManager preview) share
 * this code. Each rendered template instance gets a unique scopeId; <style>
 * blocks are rewritten so their selectors only match inside the instance, and
 * <script> blocks are run via `new Function` with a curated `vtt` API.
 *
 * SECURITY NOTE: <script> bodies execute via `new Function` in the page origin.
 * Templates are uploaded/edited by GMs/admins only (backend/assets/templates),
 * so we treat them as TRUSTED CONTENT. Do not enable for untrusted uploads.
 */

import { executeDiceRoll, getEffectiveRollExpression, readRollCheckTarget } from './diceRollUtils'
import { ENABLE_L5R } from '../../config'
import { SHEET_UI_CSS } from './sheetUiCss'

const INJECTED_ATTR = 'data-vtt-injected'
const SHEET_STYLE_ID = 'vtt-ui-styles'

// Te same nazwy zmiennych co w ramce mode_2, z tokenow motywu mode_1 (--color-*).
const SHEET_TOKEN_BRIDGE = `
.note-template-renderer.vtt-sheet {
  --bg: var(--color-bg);
  --panel: var(--color-panel);
  --panel2: var(--color-panel-elevated);
  --text: var(--color-text);
  --dim: var(--color-text-dim);
  --accent: var(--color-accent);
  --accent-text: var(--color-text-strong);
  --border: var(--color-border-strong);
  --danger: var(--color-danger);
  --ok: var(--color-success-strong);
  --bg-deep: var(--color-bg-deep);
  --bg-deeper: var(--color-bg-deeper);
  --panel-alt: var(--color-panel-alt);
  --panel-input: var(--color-panel-input);
  --accent-hover: var(--color-accent-hover);
  --bg-rgb: var(--color-bg-rgb);
  --bg-deep-rgb: var(--color-bg-deep-rgb);
  --panel-rgb: var(--color-panel-rgb);
  --panel-alt-rgb: var(--color-panel-alt-rgb);
  --panel2-rgb: var(--color-panel-elevated-rgb);
  --panel-input-rgb: var(--color-panel-input-rgb);
  --border-rgb: var(--color-border-rgb);
  --border-strong-rgb: var(--color-border-strong-rgb);
  --accent-rgb: var(--color-accent-rgb);
  --accent-hover-rgb: var(--color-accent-hover-rgb);
  --text-rgb: var(--color-text-rgb);
  --text-strong-rgb: var(--color-text-strong-rgb);
  --ok-rgb: var(--color-success-strong-rgb);
  --danger-rgb: var(--color-danger-rgb);
  --scrollbar-rgb: var(--color-scrollbar-rgb);
}
`

function sheetLooksLikeL5r(html) {
  return /l5r-sheet|data-l5r-roll/i.test(html || '')
}

function ensureSheetStyles() {
  if (typeof document === 'undefined') return
  let el = document.getElementById(SHEET_STYLE_ID)
  if (!el) {
    el = document.createElement('style')
    el.id = SHEET_STYLE_ID
    document.head.appendChild(el)
  }
  // Wyższa szczegółowość niż .note-template-renderer input / .roll-btn w App.css.
  const scoped = SHEET_UI_CSS.split('.vtt-sheet').join('.note-template-renderer.vtt-sheet')
  el.textContent = SHEET_TOKEN_BRIDGE + scoped
}

/**
 * Resolve an L5R roll button into { ring, skill, label }.
 * Supported attributes:
 *  - data-l5r-ring="@field" | "<ringName>" | "<number>"  (direct ring dice)
 *  - data-l5r-ring-select="<field>" + data-l5r-ring-prefix="ring_"  (indirect: read select, look up prefix+value)
 *  - data-l5r-skill="@field" | "<number>"  (direct skill dice)
 *  - data-l5r-skill-select="<field>" + data-l5r-skill-prefix="skill_martial_"  (indirect)
 *  - data-l5r-label="..."  (with @field substitution; ring name appended when known)
 *  - data-l5r-active-ring="active_ring"  (optional; field updated when rolling a ring-only button)
 */
function toInt(v) {
  const n = parseInt(String(v ?? '').trim(), 10)
  return isNaN(n) ? 0 : n
}

export function resolveL5RRoll(btn, getFieldValue) {
  let ring = 0
  let ringName = ''
  const ringSelect = btn.getAttribute('data-l5r-ring-select')
  const ringPrefix = btn.getAttribute('data-l5r-ring-prefix') || ''
  const ringSpec = (btn.getAttribute('data-l5r-ring') || '').trim()
  if (ringSelect) {
    ringName = String(getFieldValue(ringSelect) || '').trim()
    if (ringName) ring = toInt(getFieldValue(ringPrefix + ringName))
  } else if (ringSpec) {
    if (ringSpec[0] === '@') {
      ring = toInt(getFieldValue(ringSpec.slice(1)))
      const m = ringSpec.slice(1).match(/^ring_(\w+)$/)
      if (m) ringName = m[1]
    } else if (/^\d+$/.test(ringSpec)) {
      ring = parseInt(ringSpec, 10)
    } else {
      ringName = ringSpec
      ring = toInt(getFieldValue('ring_' + ringSpec))
    }
  }

  let skill = 0
  const skillSelect = btn.getAttribute('data-l5r-skill-select')
  const skillPrefix = btn.getAttribute('data-l5r-skill-prefix') || ''
  const skillSpec = (btn.getAttribute('data-l5r-skill') || '').trim()
  if (skillSelect) {
    const skName = String(getFieldValue(skillSelect) || '').trim()
    if (skName) skill = toInt(getFieldValue(skillPrefix + skName))
  } else if (skillSpec) {
    if (skillSpec[0] === '@') skill = toInt(getFieldValue(skillSpec.slice(1)))
    else if (/^\d+$/.test(skillSpec)) skill = parseInt(skillSpec, 10)
  }

  let label = btn.getAttribute('data-l5r-label') || ''
  label = label
    .replace(/@(\w+)/g, (_, name) => {
      const v = getFieldValue(name)
      return v === true || v === false ? '' : v || ''
    })
    .trim()
  if (ringName) {
    const capped = ringName.charAt(0).toUpperCase() + ringName.slice(1)
    label = label ? `${label} – ${capped}` : capped
  }

  const hasSkill = !!(skillSelect || skillSpec)
  const isDirectRing = !!(ringSpec && !ringSelect)
  const activeRingToSet = isDirectRing && ringName && !hasSkill ? ringName : null

  return { ring, skill, label, activeRingToSet }
}

/**
 * Parse a template HTML document and split it into body fragment, styles, and scripts.
 * - Strips <style> and <script> from the returned body so they are not double-mounted.
 * - Ignores <script src="..."> (we never execute external scripts).
 * - Falls back to treating input as a body fragment if no <body> is present.
 *
 * @param {string} html
 * @returns {{ body: string, styles: string[], scripts: string[] }}
 */
export function parseTemplateAssets(html) {
  if (!html || typeof html !== 'string') {
    return { body: '', styles: [], scripts: [] }
  }
  if (typeof DOMParser === 'undefined') {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
    return { body: bodyMatch ? bodyMatch[1] : html, styles: [], scripts: [] }
  }

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const styles = []
  const scripts = []

  doc.querySelectorAll('style').forEach((el) => {
    const css = el.textContent || ''
    if (css.trim()) styles.push(css)
  })

  doc.querySelectorAll('script').forEach((el) => {
    if (el.hasAttribute('src')) return
    const code = el.textContent || ''
    if (code.trim()) scripts.push(code)
  })

  let body = ''
  if (doc.body) {
    const bodyClone = doc.body.cloneNode(true)
    bodyClone.querySelectorAll('style, script').forEach((n) => n.remove())
    body = bodyClone.innerHTML
  } else {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
    body = bodyMatch ? bodyMatch[1] : html
    body = body.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    body = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  }

  return { body, styles, scripts }
}

/**
 * Rewrite a CSS string so every selector only matches inside an element with
 * `[data-vtt-scope="<scopeId>"]`. Handles nested at-rules and keeps
 * @keyframes / @font-face / @import unchanged.
 *
 * @param {string} cssText
 * @param {string} scopeId
 * @returns {string}
 */
export function scopeCss(cssText, scopeId) {
  if (!cssText || typeof cssText !== 'string') return ''
  const scopeSel = `[data-vtt-scope="${cssEscape(scopeId)}"]`
  const blocks = parseCssBlocks(cssText)
  return rebuild(blocks, scopeSel)

  function rebuild(items, scope) {
    return items
      .map((item) => {
        if (item.kind === 'rule') {
          return prefixSelectorList(item.selector, scope) + '{' + item.body + '}'
        }
        if (item.kind === 'at') {
          const name = item.name.toLowerCase()
          if (name === 'keyframes' || name === 'font-face' || name === 'import' || name === 'charset') {
            return '@' + item.name + (item.prelude ? ' ' + item.prelude : '') + (item.body !== null ? '{' + item.body + '}' : ';')
          }
          if (name === 'media' || name === 'supports' || name === 'container' || name === 'layer') {
            const inner = parseCssBlocks(item.body || '')
            return '@' + item.name + (item.prelude ? ' ' + item.prelude : '') + '{' + rebuild(inner, scope) + '}'
          }
          return '@' + item.name + (item.prelude ? ' ' + item.prelude : '') + (item.body !== null ? '{' + item.body + '}' : ';')
        }
        return ''
      })
      .join('\n')
  }
}

function prefixSelectorList(selectorList, scopeSel) {
  const parts = splitTopLevel(selectorList, ',')
  return parts
    .map((sel) => {
      const trimmed = sel.trim()
      if (!trimmed) return ''
      if (/^(:root|html|body)\b/i.test(trimmed)) {
        const rest = trimmed.replace(/^(:root|html|body)\b/i, '').trim()
        return rest ? `${scopeSel} ${rest}` : scopeSel
      }
      return `${scopeSel} ${trimmed}`
    })
    .filter(Boolean)
    .join(', ')
}

/**
 * Split CSS at the top level into items (rules / at-rules), respecting nested
 * braces, parentheses, strings and comments.
 */
function parseCssBlocks(text) {
  const items = []
  let i = 0
  const n = text.length
  while (i < n) {
    while (i < n && /\s/.test(text[i])) i++
    if (i >= n) break
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end === -1) break
      i = end + 2
      continue
    }
    if (text[i] === '@') {
      const at = readAtRule(text, i)
      items.push(at.item)
      i = at.next
      continue
    }
    const rule = readRule(text, i)
    if (rule) {
      items.push(rule.item)
      i = rule.next
    } else {
      i++
    }
  }
  return items
}

function readAtRule(text, start) {
  let i = start + 1
  let name = ''
  while (i < text.length && /[a-zA-Z0-9_-]/.test(text[i])) {
    name += text[i]
    i++
  }
  let prelude = ''
  while (i < text.length && text[i] !== '{' && text[i] !== ';') {
    prelude += text[i]
    i++
  }
  prelude = prelude.trim()
  if (i >= text.length) {
    return { item: { kind: 'at', name, prelude, body: null }, next: text.length }
  }
  if (text[i] === ';') {
    return { item: { kind: 'at', name, prelude, body: null }, next: i + 1 }
  }
  const body = readBalanced(text, i)
  return { item: { kind: 'at', name, prelude, body: body.content }, next: body.next }
}

function readRule(text, start) {
  let i = start
  let selector = ''
  while (i < text.length && text[i] !== '{') {
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end === -1) return null
      i = end + 2
      continue
    }
    if (text[i] === '"' || text[i] === "'") {
      const q = text[i]
      selector += text[i]
      i++
      while (i < text.length && text[i] !== q) {
        if (text[i] === '\\' && i + 1 < text.length) {
          selector += text[i] + text[i + 1]
          i += 2
        } else {
          selector += text[i]
          i++
        }
      }
      if (i < text.length) {
        selector += text[i]
        i++
      }
      continue
    }
    selector += text[i]
    i++
  }
  if (i >= text.length) return null
  const body = readBalanced(text, i)
  return { item: { kind: 'rule', selector: selector.trim(), body: body.content }, next: body.next }
}

function readBalanced(text, start) {
  let i = start + 1
  let depth = 1
  let content = ''
  while (i < text.length && depth > 0) {
    const ch = text[i]
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      const seg = end === -1 ? text.slice(i) : text.slice(i, end + 2)
      content += seg
      i += seg.length
      continue
    }
    if (ch === '"' || ch === "'") {
      const q = ch
      content += ch
      i++
      while (i < text.length && text[i] !== q) {
        if (text[i] === '\\' && i + 1 < text.length) {
          content += text[i] + text[i + 1]
          i += 2
        } else {
          content += text[i]
          i++
        }
      }
      if (i < text.length) {
        content += text[i]
        i++
      }
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) {
        i++
        break
      }
    }
    content += ch
    i++
  }
  return { content, next: i }
}

function splitTopLevel(text, sep) {
  const out = []
  let depth = 0
  let buf = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') depth--
    if (depth === 0 && ch === sep) {
      out.push(buf)
      buf = ''
    } else {
      buf += ch
    }
  }
  if (buf) out.push(buf)
  return out
}

function cssEscape(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, (c) => '\\' + c)
}

/**
 * Mount a template into `container`. Wires data-field two-way binding,
 * data-roll click handlers, scoped <style> injection and sandboxed <script>
 * execution. Returns an object with cleanup + helpers.
 *
 * Options:
 *  - container:        HTMLElement (required)
 *  - html:             full template HTML or body fragment (required)
 *  - scopeId:          unique id for this instance (required) e.g. "note-1"
 *  - fields:           initial field values (object)
 *  - onFieldChange:    (name, value) => void  — called whenever a field changes
 *                                               (user input OR vtt.setField)
 *  - readOnly:         boolean — if true, do not run scripts and skip field listeners
 *
 * @returns {{
 *   unmount: () => void,
 *   getFieldValue: (name: string) => string|boolean,
 *   getFieldElements: () => Element[],
 *   serialize: () => string,
 * }}
 */
export function mountTemplate({
  container,
  html,
  scopeId,
  fields = {},
  onFieldChange,
  readOnly = false,
}) {
  if (!container || !html) {
    return {
      unmount: () => {},
      getFieldValue: () => '',
      getFieldElements: () => [],
      serialize: () => '',
    }
  }

  const { body, styles, scripts } = parseTemplateAssets(html)
  const useSheetStyles = !sheetLooksLikeL5r(html)

  container.setAttribute('data-vtt-scope', scopeId)
  container.classList.toggle('vtt-sheet', useSheetStyles)
  if (useSheetStyles) ensureSheetStyles()
  container.innerHTML = body

  const cleanups = []
  const fieldListeners = []
  const mountListeners = []
  const destroyListeners = []
  let isApplyingFieldUpdate = false
  let unmounted = false

  // --- scoped styles ---
  styles.forEach((cssText) => {
    const styleEl = document.createElement('style')
    styleEl.setAttribute(INJECTED_ATTR, 'true')
    styleEl.setAttribute('data-vtt-scope-style', scopeId)
    styleEl.textContent = scopeCss(cssText, scopeId)
    container.appendChild(styleEl)
    cleanups.push(() => {
      if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl)
    })
  })

  // --- field bindings ---
  const fieldEls = [...container.querySelectorAll('[data-field]')]
  fieldEls.forEach((el) => {
    const name = el.getAttribute('data-field')
    if (!name) return
    const stored = Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : undefined

    if (el.type === 'checkbox') {
      el.checked = stored === true || stored === 'true' || stored === 'on'
    } else if (el.tagName === 'TEXTAREA') {
      el.value = stored ?? ''
    } else {
      el.value = stored ?? el.getAttribute('value') ?? ''
    }

    if (readOnly) return

    const handler = () => {
      const value = el.type === 'checkbox' ? el.checked : el.value
      try {
        onFieldChange && onFieldChange(name, value)
      } catch (err) {
        console.error(`[template:${scopeId}] onFieldChange callback failed`, err)
      }
      if (!isApplyingFieldUpdate) notifyScriptListeners(name, value)
    }
    const evt = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input'
    el.addEventListener(evt, handler)
    cleanups.push(() => el.removeEventListener(evt, handler))
  })

  // --- helpers ---
  const getFieldValue = (name) => {
    const el = container.querySelector(`[data-field="${cssAttrEscape(name)}"]`)
    if (!el) return ''
    if (el.type === 'checkbox') return el.checked
    return el.value || ''
  }

  const setFieldValue = (name, value) => {
    const el = container.querySelector(`[data-field="${cssAttrEscape(name)}"]`)
    if (!el) {
      console.warn(`[template:${scopeId}] setField: unknown field "${name}"`)
      return
    }
    isApplyingFieldUpdate = true
    try {
      let normalized
      if (el.type === 'checkbox') {
        const bool = value === true || value === 'true' || value === 'on' || value === 1 || value === '1'
        if (el.checked === bool) {
          isApplyingFieldUpdate = false
          return
        }
        el.checked = bool
        normalized = bool
      } else {
        const next = value == null ? '' : String(value)
        if (el.value === next) {
          isApplyingFieldUpdate = false
          return
        }
        el.value = next
        normalized = next
      }
      try {
        onFieldChange && onFieldChange(name, normalized)
      } catch (err) {
        console.error(`[template:${scopeId}] onFieldChange callback failed`, err)
      }
    } finally {
      isApplyingFieldUpdate = false
    }
  }

  // --- dice roll handlers ---
  if (!readOnly) {
    container.querySelectorAll('[data-roll]').forEach((btn) => {
      const handler = (e) => {
        e.preventDefault()
        const expr = getEffectiveRollExpression(btn)
        const label = btn.getAttribute('data-roll-label') || ''
        executeDiceRoll(expr, label, getFieldValue, readRollCheckTarget(btn))
      }
      btn.addEventListener('click', handler)
      cleanups.push(() => btn.removeEventListener('click', handler))
    })
  }

  // --- L5R roll handlers (only present in builds with EnableL5r) ---
  if (!readOnly && ENABLE_L5R) {
    container.querySelectorAll('[data-l5r-roll]').forEach((btn) => {
      const handler = (e) => {
        e.preventDefault()
        const detail = resolveL5RRoll(btn, getFieldValue)
        if (detail.activeRingToSet) {
          const activeRingField = btn.getAttribute('data-l5r-active-ring') || 'active_ring'
          setFieldValue(activeRingField, detail.activeRingToSet)
        }
        const { activeRingToSet: _drop, ...rollDetail } = detail
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('vtt:l5r-roll', { detail: rollDetail }))
        }
      }
      btn.addEventListener('click', handler)
      cleanups.push(() => btn.removeEventListener('click', handler))
    })
  }

  // --- script sandbox ---
  function notifyScriptListeners(name, value) {
    if (unmounted) return
    fieldListeners.forEach((cb) => {
      try {
        cb(name, value)
      } catch (err) {
        console.error(`[template:${scopeId}] onFieldChange handler failed`, err)
      }
    })
  }

  if (!readOnly && scripts.length > 0) {
    const fieldsSnapshot = Object.freeze({ ...fields })
    const vtt = {
      scopeId,
      root: container,
      fields: fieldsSnapshot,
      getField: getFieldValue,
      setField: setFieldValue,
      onFieldChange: (cb) => {
        if (typeof cb === 'function') fieldListeners.push(cb)
      },
      onMount: (cb) => {
        if (typeof cb === 'function') mountListeners.push(cb)
      },
      onDestroy: (cb) => {
        if (typeof cb === 'function') destroyListeners.push(cb)
      },
    }
    Object.freeze(vtt)

    scripts.forEach((code, idx) => {
      try {
        const fn = new Function('vtt', '"use strict";\n' + code)
        fn(vtt)
      } catch (err) {
        console.error(`[template:${scopeId}] script #${idx} failed to run`, err)
      }
    })

    mountListeners.forEach((cb) => {
      try {
        cb()
      } catch (err) {
        console.error(`[template:${scopeId}] onMount handler failed`, err)
      }
    })
  }

  function unmount() {
    if (unmounted) return
    unmounted = true
    destroyListeners.forEach((cb) => {
      try {
        cb()
      } catch (err) {
        console.error(`[template:${scopeId}] onDestroy handler failed`, err)
      }
    })
    cleanups.forEach((fn) => {
      try {
        fn()
      } catch (err) {
        console.error(`[template:${scopeId}] cleanup failed`, err)
      }
    })
    fieldListeners.length = 0
    mountListeners.length = 0
    destroyListeners.length = 0
    if (container.getAttribute('data-vtt-scope') === scopeId) {
      container.removeAttribute('data-vtt-scope')
      container.classList.remove('vtt-sheet')
    }
  }

  return {
    unmount,
    getFieldValue,
    setFieldValue,
    getFieldElements: () => [...container.querySelectorAll('[data-field]')],
    serialize: () => serializeTemplate({ container, originalStyles: styles, originalScripts: scripts }),
  }
}

function cssAttrEscape(value) {
  return String(value).replace(/(["\\])/g, '\\$1')
}

/**
 * Build an HTML string suitable for export: current field values inlined as
 * value=/checked attributes, plus the original (unscoped) styles and scripts
 * so the exported file behaves the same when opened standalone.
 */
function serializeTemplate({ container, originalStyles, originalScripts }) {
  const clone = container.cloneNode(true)
  clone.querySelectorAll(`[${INJECTED_ATTR}]`).forEach((n) => n.remove())
  clone.removeAttribute('data-vtt-scope')
  clone.querySelectorAll('[data-field]').forEach((el) => {
    if (el.tagName === 'INPUT' && el.getAttribute('type') === 'checkbox') {
      if (el.checked) el.setAttribute('checked', '')
      else el.removeAttribute('checked')
    } else if (el.tagName === 'TEXTAREA') {
      el.textContent = el.value || ''
    } else if (el.tagName === 'INPUT') {
      el.setAttribute('value', el.value || '')
    }
  })
  const bodyHtml = clone.innerHTML
  const stylesHtml = originalStyles.map((s) => `<style>\n${s}\n</style>`).join('\n')
  const scriptsHtml = originalScripts.map((s) => `<script>\n${s}\n</script>`).join('\n')
  return { bodyHtml, stylesHtml, scriptsHtml }
}
