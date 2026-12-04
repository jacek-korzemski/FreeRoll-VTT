import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost, apiUpload, assetUrl } from './api.js'
import { t } from './i18n.js'

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp']

function matchesTypes(entry, types) {
  if (!types || !types.length) return true
  return types.some((ty) => {
    if (ty === 'image') return IMAGE_EXT.includes(entry.ext)
    return entry.ext === ty
  })
}

function isGlobalPath(path) {
  return path === 'global' || String(path || '').startsWith('global/')
}

function formatSize(n) {
  if (n > 1048576) return (n / 1048576).toFixed(1) + ' MB'
  if (n > 1024) return Math.round(n / 1024) + ' KB'
  return n + ' B'
}

/** Przegladarka plikow. mode="manage" (panel MG) albo "pick" (wybor pliku dla widgetu). `canUpload` false: tylko odczyt (gracz). */
export default function AssetBrowser({ mode = 'manage', types = [], onPick, onClose, toast, canUpload = true }) {
  const [entries, setEntries] = useState([])
  const [info, setInfo] = useState({ allowed: [], maxBytes: 0 })
  const [dir, setDir] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef(null)

  const load = useCallback(async () => {
    try {
      const res = await apiGet('assets-list')
      setEntries(res.entries)
      setInfo({ allowed: res.allowed, maxBytes: res.maxBytes })
    } catch (e) {
      toast(e.message)
    }
  }, [toast])

  useEffect(() => { load() }, [load])

  const upload = async (files) => {
    setBusy(true)
    for (const file of files) {
      try {
        await apiUpload(file, dir)
      } catch (e) {
        toast(`${file.name}: ${e.message}`)
      }
    }
    setBusy(false)
    load()
  }

  const dirs = entries.filter((e) => e.type === 'dir')
  const readOnly = !canUpload || isGlobalPath(dir)
  const inDir = entries.filter((e) => {
    const parent = e.path.includes('/') ? e.path.slice(0, e.path.lastIndexOf('/')) : ''
    return parent === dir
  })
  const subDirs = inDir.filter((e) => e.type === 'dir')
  const files = inDir.filter((e) => e.type === 'file' && (mode === 'manage' || matchesTypes(e, types)))
  const crumbs = dir ? dir.split('/') : []

  const remove = async (entry) => {
    if (!window.confirm(`${t('deleteConfirm')}\n${entry.path}`)) return
    try {
      await apiPost('asset-delete', { path: entry.path })
      load()
    } catch (e) {
      toast(e.message)
    }
  }

  const mkdir = async () => {
    const name = window.prompt(t('folderName'))
    if (!name || !name.trim()) return
    try {
      await apiPost('asset-mkdir', { path: (dir ? dir + '/' : '') + name.trim() })
      load()
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={'modal assets' + (dragOver ? ' is-dragover' : '')}
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          if (!readOnly && e.dataTransfer.files.length) upload(Array.from(e.dataTransfer.files))
        }}
      >
        <div className="modal-head">
          <strong>{mode === 'pick' ? t('pick') : t('files')}</strong>
          <span className="crumbs">
            <button type="button" onClick={() => setDir('')}>files</button>
            {crumbs.map((c, i) => (
              <button type="button" key={i} onClick={() => setDir(crumbs.slice(0, i + 1).join('/'))}>/ {c}</button>
            ))}
          </span>
          <span className="spacer" />
          {!readOnly && <button type="button" onClick={mkdir}>{t('newFolder')}</button>}
          {!readOnly && <button type="button" className="primary" disabled={busy} onClick={() => fileInput.current.click()}>{t('upload')}</button>}
          {!readOnly && <input ref={fileInput} type="file" multiple hidden onChange={(e) => { upload(Array.from(e.target.files)); e.target.value = '' }} />}
          <button type="button" onClick={onClose}>{t('close')}</button>
        </div>

        <div className="modal-body">
          {dir !== '' && (
            <div className="asset-row is-dir" onClick={() => setDir(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '')}>
              <span className="asset-icon">{'\u2B06'}</span>
              <span className="asset-name">..</span>
            </div>
          )}
          {subDirs.map((d) => (
            <div key={d.path} className="asset-row is-dir" onClick={() => setDir(d.path)}>
              <span className="asset-icon">{'\u{1F4C1}'}</span>
              <span className="asset-name">{d.name}</span>
              {mode === 'manage' && !isGlobalPath(d.path) && <button type="button" onClick={(e) => { e.stopPropagation(); remove(d) }}>{t('delete')}</button>}
            </div>
          ))}
          {files.map((f) => (
            <div
              key={f.path}
              className="asset-row"
              onClick={mode === 'pick' ? () => onPick(f.path) : undefined}
            >
              <span className="asset-icon">
                {IMAGE_EXT.includes(f.ext)
                  ? <img src={assetUrl(f.path)} alt="" className="asset-thumb" loading="lazy" />
                  : f.ext === 'pdf' ? '\u{1F4D5}' : f.ext === 'html' ? '\u{1F4C4}' : '{ }'}
              </span>
              <span className="asset-name">{f.name}</span>
              <span className="asset-size">{formatSize(f.size)}</span>
              {mode === 'manage' && (
                <>
                  <button type="button" title={t('copyPath')} onClick={() => navigator.clipboard && navigator.clipboard.writeText(f.path)}>{'\u29C9'}</button>
                  <a className="btn" href={assetUrl(f.path)} target="_blank" rel="noreferrer">{'\u2197'}</a>
                  {!isGlobalPath(f.path) && <button type="button" onClick={() => remove(f)}>{t('delete')}</button>}
                </>
              )}
            </div>
          ))}
          {subDirs.length === 0 && files.length === 0 && <div className="muted pad">{t('noFiles')}</div>}
        </div>

        {canUpload && (
          <div className="modal-foot muted">
            {readOnly ? t('sharedReadOnly') : t('dropHint')} {'\u00B7'} {t('allowed')}: {info.allowed.join(', ')} {info.maxBytes ? `(max ${Math.round(info.maxBytes / 1048576)} MB)` : ''}
            {dirs.length === 0 && ''}
          </div>
        )}
      </div>
    </div>
  )
}
