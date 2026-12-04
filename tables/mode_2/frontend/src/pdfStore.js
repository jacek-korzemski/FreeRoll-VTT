import { profileQueue, profileSnapshot } from './profileStore.js'

const DB_NAME = 'vtt2_pdf_storage'
const STORE = 'pdfs'
const DB_VERSION = 1

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = (event) => {
      const db = event.target.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function newId() {
  return `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export async function saveLocalPdf(file) {
  const id = newId()
  const buffer = await file.arrayBuffer()
  const db = await openDB()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(buffer, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  const meta = { id, name: String(file.name || 'pdf').slice(0, 120), size: file.size || buffer.byteLength }
  const snap = profileSnapshot()
  const list = (snap && Array.isArray(snap.pdfs) ? snap.pdfs : []).filter((item) => item && item.id !== id)
  list.push(meta)
  profileQueue({ pdfs: list })
  return meta
}

export async function loadLocalPdfBlob(id) {
  try {
    const db = await openDB()
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    if (!result) return null
    return new Blob([result], { type: 'application/pdf' })
  } catch (e) {
    return null
  }
}

export async function deleteLocalPdf(id) {
  try {
    const db = await openDB()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch (e) {
    /* ignore */
  }
  const snap = profileSnapshot()
  const list = (snap && Array.isArray(snap.pdfs) ? snap.pdfs : []).filter((item) => item && item.id !== id)
  const open = { ...(snap && snap.pdfOpen ? snap.pdfOpen : {}) }
  Object.keys(open).forEach((widgetId) => {
    if (open[widgetId] && open[widgetId].source === 'local' && open[widgetId].id === id) delete open[widgetId]
  })
  profileQueue({ pdfs: list, pdfOpen: open })
}

export function rememberPdfOpen(widgetId, choice) {
  const snap = profileSnapshot()
  const open = { ...(snap && snap.pdfOpen ? snap.pdfOpen : {}) }
  if (choice) open[widgetId] = choice
  else delete open[widgetId]
  profileQueue({ pdfOpen: open })
}

export function nativePdfSupported() {
  const ua = navigator.userAgent || ''
  if (/iPad|iPhone|iPod/i.test(ua)) return false
  if (navigator.pdfViewerEnabled === false) return false
  return true
}
