import { useEffect, useRef, useState } from 'react'
import { assetUrl } from './api.js'
import { t } from './i18n.js'
import { profileSnapshot, profileSubscribe } from './profileStore.js'
import { deleteLocalPdf, loadLocalPdfBlob, nativePdfSupported, rememberPdfOpen, saveLocalPdf } from './pdfStore.js'

function sameChoice(a, b) {
  if (!a && !b) return true
  if (!a || !b) return false
  return a.source === b.source && (a.id || '') === (b.id || '')
}

function fileName(path) {
  const parts = String(path || '').split('/')
  return parts[parts.length - 1] || path
}

function sideStorageKey(widgetId) {
  return 'vtt2pdfSide:' + widgetId
}

function readSideOpen(widgetId) {
  try {
    return localStorage.getItem(sideStorageKey(widgetId)) !== '0'
  } catch (err) {
    return true
  }
}

export default function PdfHost({ widget, me, mutate, pickAsset, children }) {
  const [meta, setMeta] = useState([])
  const [choice, setChoice] = useState(null)
  const [missing, setMissing] = useState({})
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [sideOpen, setSideOpen] = useState(() => readSideOpen(widget.id))
  const blobRef = useRef(null)
  // zarządza MG oraz właściciel; cudzy udostępniony widget jest tylko do odczytu
  const own = !!(widget.owner && widget.owner === (me && me.id))
  const canManage = !!(me && (me.isGm || me.realGm)) || own
  // MG w zakładce gracza nie ma jego plików z dysku: widzi tylko plik stołu i nie rusza listy lokalnej.
  const spectator = !!(me && me.spectator)
  const path = widget.data && typeof widget.data.path === 'string' ? widget.data.path : ''
  const active = spectator
    ? (path ? { source: 'shared' } : null)
    : (choice || (path ? { source: 'shared' } : null))
  const nativeOk = nativePdfSupported()

  useEffect(() => {
    const apply = (snap) => {
      if (!snap) return
      setMeta(Array.isArray(snap.pdfs) ? snap.pdfs : [])
      const saved = snap.pdfOpen && snap.pdfOpen[widget.id]
      if (saved && saved.source) {
        setChoice((prev) => (sameChoice(prev, saved) ? prev : saved))
      }
    }
    apply(profileSnapshot())
    return profileSubscribe(apply)
  }, [widget.id])

  useEffect(() => () => {
    if (blobRef.current) URL.revokeObjectURL(blobRef.current)
  }, [])

  useEffect(() => {
    let dead = false
    const dropBlob = () => {
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current)
        blobRef.current = null
      }
    }
    async function resolve() {
      if (!active) {
        dropBlob()
        setUrl('')
        return
      }
      if (active.source !== 'local') {
        dropBlob()
        setUrl(path ? assetUrl(path) : '')
        setLoading(false)
        return
      }
      setLoading(true)
      const blob = await loadLocalPdfBlob(active.id)
      if (dead) return
      dropBlob()
      if (!blob) {
        setMissing((prev) => ({ ...prev, [active.id]: true }))
        setUrl('')
      } else {
        const next = URL.createObjectURL(blob)
        blobRef.current = next
        setUrl(next)
        setMissing((prev) => {
          if (!prev[active.id]) return prev
          const copy = { ...prev }
          delete copy[active.id]
          return copy
        })
      }
      setLoading(false)
    }
    resolve()
    return () => { dead = true }
  }, [active && active.source, active && active.id, path])

  const choose = (next) => {
    setChoice(next)
    if (!spectator) rememberPdfOpen(widget.id, next)
  }

  const addLocal = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/pdf,.pdf'
    input.onchange = async () => {
      const file = input.files && input.files[0]
      if (!file) return
      try {
        const saved = await saveLocalPdf(file)
        choose({ source: 'local', id: saved.id })
      } catch (err) {
        window.alert(err.message || String(err))
      }
    }
    input.click()
  }

  const removeLocal = async (event, item) => {
    event.stopPropagation()
    if (!window.confirm(t('pdfRemoveConfirm'))) return
    await deleteLocalPdf(item.id)
    if (active && active.source === 'local' && active.id === item.id) setChoice(null)
  }

  const pickShared = async () => {
    if (!pickAsset || !mutate) return
    try {
      const picked = await pickAsset(['pdf'])
      if (!picked) return
      await mutate([{ op: 'data', id: widget.id, set: { path: picked } }])
      choose({ source: 'shared' })
    } catch (err) {
      window.alert(err.message || String(err))
    }
  }

  const clearShared = async () => {
    if (!mutate) return
    try {
      await mutate([{ op: 'data', id: widget.id, unset: ['path'] }])
      if (active && active.source === 'shared') setChoice(null)
    } catch (err) {
      window.alert(err.message || String(err))
    }
  }

  const viewName = active && active.source === 'local'
    ? ((meta.find((item) => item.id === active.id) || {}).name || '')
    : fileName(path)

  const toggleSide = () => {
    setSideOpen((open) => {
      const next = !open
      try { localStorage.setItem(sideStorageKey(widget.id), next ? '1' : '0') } catch (err) { /* prywatny tryb przeglądarki */ }
      return next
    })
  }

  return (
    <div className={'pdf-host' + (sideOpen ? '' : ' is-side-closed')}>
      <aside className="pdf-side">
        <button
          type="button"
          className="pdf-side-toggle"
          onClick={toggleSide}
          title={sideOpen ? t('pdfHideList') : t('pdfShowList')}
          aria-expanded={sideOpen}
        >
          {sideOpen ? '‹' : '›'}
        </button>
        <div className="pdf-side-label">{t('pdfShared')}</div>
        {path ? (
          <button
            type="button"
            className={'pdf-row' + (active && active.source === 'shared' ? ' is-on' : '')}
            onClick={() => choose({ source: 'shared' })}
            title={path}
          >
            <span>{fileName(path)}</span>
          </button>
        ) : (
          <div className="pdf-muted">{t('pdfNoShared')}</div>
        )}
        {canManage && (
          <div className="pdf-actions">
            <button type="button" onClick={pickShared}>{t('pdfPick')}</button>
            {path && <button type="button" onClick={clearShared}>{t('pdfClear')}</button>}
          </div>
        )}
        {!spectator && <div className="pdf-side-label">{t('pdfLocal')}</div>}
        {!spectator && meta.map((item) => {
          const gone = !!missing[item.id]
          return (
            <button
              type="button"
              key={item.id}
              className={'pdf-row' + (active && active.source === 'local' && active.id === item.id ? ' is-on' : '') + (gone ? ' is-missing' : '')}
              onClick={() => { if (!gone) choose({ source: 'local', id: item.id }) }}
              title={gone ? t('pdfMissing') : item.name}
            >
              <span>{gone ? `${t('pdfMissing')}: ${item.name}` : item.name}</span>
              <em
                className="pdf-x"
                onClick={(event) => removeLocal(event, item)}
                title={t('pdfRemove')}
              >
                ×
              </em>
            </button>
          )
        })}
        {!spectator && <button type="button" className="pdf-add" onClick={addLocal}>{t('pdfAdd')}</button>}
      </aside>
      <div className="pdf-main">
        {children({
          url,
          loading,
          name: viewName,
          hint: !nativeOk ? t('pdfLegacyHint') : '',
        })}
      </div>
    </div>
  )
}
