const cfg = window.__VTT2__ || {}

export const IS_DEV = !cfg.apiPath
export const API = cfg.apiPath || '/api.php'
export const LANG = cfg.language || (navigator.language && navigator.language.startsWith('pl') ? 'pl' : 'en')
export const LOGOUT_URL = cfg.logoutUrl || ''

function clientId() {
  let cid = sessionStorage.getItem('vtt2_cid')
  if (!cid) {
    cid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    sessionStorage.setItem('vtt2_cid', cid)
  }
  return cid
}

function headers(extra) {
  const h = { 'X-VTT': '1', 'X-VTT-Client': clientId(), ...extra }
  if (IS_DEV) {
    h['X-Dev-Role'] = localStorage.getItem('vtt2_dev_role') || 'gm'
    h['X-Dev-Name'] = encodeURIComponent(localStorage.getItem('vtt2_name') || '')
  }
  return h
}

async function handle(res) {
  let json = null
  try {
    json = await res.json()
  } catch (e) {
    throw new Error('HTTP ' + res.status)
  }
  if (!json.success) {
    const err = new Error(json.error || 'HTTP ' + res.status)
    err.status = res.status
    if (json.profile) err.profile = json.profile
    throw err
  }
  return json
}

export async function apiGet(action, params = {}) {
  const url = new URL(API, location.href)
  url.searchParams.set('action', action)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  return handle(await fetch(url, { credentials: 'include', headers: headers(), cache: 'no-store' }))
}

export async function apiPost(action, body = {}, params = {}, { keepalive = false } = {}) {
  const url = new URL(API, location.href)
  url.searchParams.set('action', action)
  Object.entries(params).forEach(([k, v]) => {
    if (v != null && v !== '') url.searchParams.set(k, v)
  })
  return handle(await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
    keepalive,
  }))
}

export async function apiUpload(file, dir, filename = '') {
  const url = new URL(API, location.href)
  url.searchParams.set('action', 'asset-upload')
  const form = new FormData()
  if (filename) form.append('file', file, filename)
  else form.append('file', file)
  form.append('dir', dir || '')
  return handle(await fetch(url, { method: 'POST', credentials: 'include', headers: headers(), body: form }))
}

/** Klucz z auth. Ramka widgetu nie wysyła ciasteczka, więc obrazki niosą go w adresie. */
let assetKey = ''
export function setAssetKey(key) {
  assetKey = key || ''
}

function applyAssetKey(url) {
  if (assetKey) url.searchParams.set('k', assetKey)
  return url
}

/** Absolutny adres pliku z files/ (obrazki, pdf). Uzywany w widgetach i podgladzie. */
export function assetUrl(path) {
  const url = new URL(API, location.href)
  url.searchParams.set('action', 'asset-file')
  url.searchParams.set('path', path)
  return applyAssetKey(url).href
}

/** Prefiks do SDK: VTT.assets.url(path) = base + path. */
export function assetBase() {
  const url = new URL(API, location.href)
  url.searchParams.set('action', 'asset-file')
  applyAssetKey(url)
  return url.href + '&path='
}

export async function fetchAssetText(path) {
  const res = await fetch(assetUrl(path), { credentials: 'include', headers: headers() })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.text()
}

export async function fetchAssetBinary(path) {
  const res = await fetch(assetUrl(path), { credentials: 'include', headers: headers() })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.arrayBuffer()
}

export async function fetchWidgetHtml(id) {
  const url = new URL(API, location.href)
  url.searchParams.set('action', 'widget-file')
  url.searchParams.set('id', id)
  const res = await fetch(url, { credentials: 'include', headers: headers(), cache: 'no-store' })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.text()
}
