import { apiGet, apiPost } from './api.js'
import { scaleGrid, LAYOUT_V } from './layout.js'

const NAMES_KEY = 'vtt2_names'
const LEGACY_UI_KEY = 'vtt2_ui'

function prefix(pid) {
  return `vtt2u:${pid}:`
}

function mapOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value
}

function mapZ(value) {
  const src = mapOf(value)
  const out = {}
  Object.keys(src).forEach((id) => {
    const n = Number(src[id])
    if (/^w\d{1,8}$/.test(id) && Number.isFinite(n) && n > 0) out[id] = Math.min(1000000, Math.round(n))
  })
  return out
}

function mapFloat(value) {
  const src = mapOf(value)
  const out = {}
  Object.keys(src).forEach((id) => {
    const box = src[id]
    if (!/^w\d{1,8}$/.test(id) || !box || typeof box !== 'object') return
    out[id] = {
      x: Math.max(0, Math.min(20000, Math.round(Number(box.x) || 0))),
      y: Math.max(0, Math.min(20000, Math.round(Number(box.y) || 0))),
      w: Math.max(16, Math.min(8000, Math.round(Number(box.w) || 16))),
      h: Math.max(16, Math.min(8000, Math.round(Number(box.h) || 16))),
    }
  })
  return out
}

export function normalizeUi(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  let grid = mapOf(src.grid)
  let v = Number(src.v) >= LAYOUT_V ? LAYOUT_V : 1
  if (v < LAYOUT_V) {
    const next = {}
    Object.keys(grid).forEach((id) => {
      const entry = grid[id]
      if (!entry || !entry.grid) return
      next[id] = { ...entry, grid: scaleGrid(entry.grid) }
    })
    grid = next
    v = LAYOUT_V
  }
  return {
    min: mapOf(src.min),
    max: typeof src.max === 'string' ? src.max : null,
    grid,
    autoLayout: !!src.autoLayout,
    z: mapZ(src.z),
    float: mapFloat(src.float),
    v,
  }
}

export function bumpZ(z, id) {
  const next = { ...(z || {}) }
  const top = Object.keys(next).reduce((m, key) => Math.max(m, next[key] || 0), 0)
  next[id] = top + 1
  return next
}

function uiIsDefault(ui) {
  return Object.keys(ui.min).length === 0
    && !ui.max
    && Object.keys(ui.grid).length === 0
    && !ui.autoLayout
    && Object.keys(ui.z || {}).length === 0
    && Object.keys(ui.float || {}).length === 0
}

function readJson(pid, key, fallback) {
  try {
    const raw = localStorage.getItem(prefix(pid) + key)
    if (raw == null || raw === '') return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
}

function writeJson(pid, key, value) {
  try {
    localStorage.setItem(prefix(pid) + key, JSON.stringify(value))
  } catch (e) { /* brak miejsca albo tryb prywatny: serwer i tak trzyma kopie */ }
}

export function loadUi(pid) {
  return normalizeUi(readJson(pid, 'ui', {}))
}

export function loadPdfs(pid) {
  const list = readJson(pid, 'pdfs', [])
  return Array.isArray(list) ? list : []
}

export function loadPdfOpen(pid) {
  return mapOf(readJson(pid, 'pdfOpen', {}))
}

export function rememberName(name) {
  const clean = String(name || '').trim()
  if (!clean) return
  let names = []
  try {
    names = JSON.parse(localStorage.getItem(NAMES_KEY) || '[]')
  } catch (e) {
    names = []
  }
  if (!Array.isArray(names)) names = []
  names = names.filter((n) => typeof n === 'string' && n.trim() && n.trim() !== clean)
  names.unshift(clean)
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names.slice(0, 24)))
  } catch (e) { /* ignore */ }
}

/**
 * Profil na serwerze wygrywa z przegladarka. Zapis lokalny idzie od razu,
 * na serwer z opoznieniem. baseRev starszy niz serwer = bierzemy dokument serwera.
 * Wyjatek: swiezy profil (rev 0) przejmuje to, co przegladarka juz ma (takze stary klucz `vtt2_ui`),
 * zeby aktualizacja stolu nie kasowala ukladu.
 */
export function createProfileSync(pid, { legacy = false } = {}) {
  let rev = 0
  let pulled = false
  let sending = false
  let timer = 0
  let pending = null
  let uiListener = null
  let self = null

  function snapshot() {
    return { ui: loadUi(pid), pdfs: loadPdfs(pid), pdfOpen: loadPdfOpen(pid), rev }
  }

  function emitUi() {
    if (uiListener) uiListener(snapshot())
  }

  // Tylko aktywny profil budzi subskrybentow (widgety PDF mogą się zamontować przed podpięciem profilu).
  function emitSide() {
    if (active !== self) return
    const snap = snapshot()
    sideSubs.forEach((fn) => {
      try { fn(snap) } catch (e) { /* ignore */ }
    })
  }

  function writeServer(profile) {
    const data = (profile && profile.data) || {}
    rev = profile && profile.rev ? profile.rev : 0
    if (data.ui && typeof data.ui === 'object') writeJson(pid, 'ui', normalizeUi(data.ui))
    else writeJson(pid, 'ui', normalizeUi({}))
    writeJson(pid, 'pdfs', Array.isArray(data.pdfs) ? data.pdfs : [])
    writeJson(pid, 'pdfOpen', mapOf(data.pdfOpen))
    pulled = true
  }

  /** Nowy profil na serwerze: wyslij to, co lokalnie jest. Zwraca true, gdy jest co wyslac. */
  function seedFromLocal() {
    let ui = normalizeUi(readJson(pid, 'ui', {}))
    if (uiIsDefault(ui) && legacy) {
      try {
        const raw = JSON.parse(localStorage.getItem(LEGACY_UI_KEY) || 'null')
        if (raw && typeof raw === 'object') ui = normalizeUi(raw)
      } catch (e) { /* ignore */ }
    }
    const pdfs = loadPdfs(pid)
    const pdfOpen = loadPdfOpen(pid)
    if (uiIsDefault(ui) && pdfs.length === 0 && Object.keys(pdfOpen).length === 0) return false
    if (legacy) localStorage.removeItem(LEGACY_UI_KEY)
    rev = 0
    pulled = true
    queue({ ui, pdfs, pdfOpen })
    return true
  }

  async function pull() {
    const res = await apiGet('profile-get', { pid })
    // Zmiana zrobiona w trakcie pobierania zostanie rozstrzygnieta przy zapisie (409 = serwer wygrywa).
    if (pulled && (pending || sending)) return snapshot()
    if (!pulled && (!res.profile || !res.profile.rev) && seedFromLocal()) {
      emitUi()
      emitSide()
      return snapshot()
    }
    writeServer(res.profile)
    emitUi()
    emitSide()
    return snapshot()
  }

  function noteRev(next) {
    if (!pulled || next == null || sending || pending) return
    if (Number(next) !== rev) pull().catch(() => {})
  }

  function queue(partial) {
    if (!pulled || !partial) return
    if (partial.ui) writeJson(pid, 'ui', normalizeUi(partial.ui))
    if (partial.pdfs) writeJson(pid, 'pdfs', partial.pdfs)
    if (partial.pdfOpen) writeJson(pid, 'pdfOpen', mapOf(partial.pdfOpen))
    pending = { ...(pending || {}), ...partial }
    if (partial.pdfs || partial.pdfOpen) emitSide()
    clearTimeout(timer)
    timer = setTimeout(flush, 1500)
  }

  /** `keepalive === true`: zapis przy zamykaniu karty. */
  async function flush(keepalive) {
    clearTimeout(timer)
    if (!pending) return
    if (sending) {
      timer = setTimeout(flush, 400)
      return
    }
    sending = true
    const set = pending
    pending = null
    const baseRev = rev
    try {
      const res = await apiPost('profile-save', { baseRev, set }, { pid }, { keepalive: keepalive === true })
      if (res.profile) rev = res.profile.rev || rev
    } catch (err) {
      if (err.status === 409 && err.profile) {
        pending = null
        writeServer(err.profile)
        emitUi()
        emitSide()
      } else {
        pending = { ...set, ...(pending || {}) }
        timer = setTimeout(flush, 4000)
      }
    } finally {
      sending = false
    }
  }

  self = {
    pull,
    noteRev,
    queue,
    flush,
    listen(fn) { uiListener = fn },
    snapshot,
    get rev() { return rev },
    get ready() { return pulled },
  }
  return self
}

let active = null
const sideSubs = new Set()

export function bindProfileSync(sync) {
  active = sync || null
}

export function profileQueue(partial) {
  if (active) active.queue(partial)
}

/** Lista PDF i otwarte pliki aktywnego profilu. Działa także, gdy profil podepnie się później. */
export function profileSubscribe(fn) {
  sideSubs.add(fn)
  return () => sideSubs.delete(fn)
}

export function profileSnapshot() {
  if (!active || !active.ready) return null
  return active.snapshot()
}
