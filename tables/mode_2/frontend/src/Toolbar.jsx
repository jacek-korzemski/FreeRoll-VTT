import { useEffect, useRef, useState } from 'react'
import { apiGet, LOGOUT_URL } from './api.js'
import { t } from './i18n.js'

function AddMenu({ widgets, onAdd, toast }) {
  const [open, setOpen] = useState(false)
  const [catalog, setCatalog] = useState([])
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    apiGet('widgets-list').then((r) => setCatalog(r.widgets)).catch((e) => toast(e.message))
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open, toast])

  return (
    <div className="menu" ref={ref}>
      <button type="button" className="primary" onClick={() => setOpen((o) => !o)}>{t('addWidget')}</button>
      {open && (
        <div className="menu-list">
          {catalog.map((c) => {
            const used = c.manifest.singleton && widgets.some((w) => w.src === c.src)
            return (
              <button
                type="button"
                key={c.src}
                disabled={used}
                onClick={() => { setOpen(false); onAdd(c.src) }}
              >
                {c.manifest.name}
                {c.manifest.singleton && <em className="badge">{t('singleton')}</em>}
                {c.origin === 'file' && <em className="badge">files/</em>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function Toolbar({ me, state, editLayout, onToggleEdit, onAdd, onFiles, onGrid, onName, toast }) {
  return (
    <header className="toolbar">
      <strong className="brand">FreeRoll</strong>
      {me.isGm && (
        <>
          <AddMenu widgets={state.widgets} onAdd={onAdd} toast={toast} />
          <button type="button" onClick={onFiles}>{t('files')}</button>
          <button type="button" className={editLayout ? 'primary' : ''} onClick={onToggleEdit}>
            {editLayout ? t('doneLayout') : t('editLayout')}
          </button>
          {editLayout && (
            <button type="button" title={t('gridSize')} onClick={onGrid}>
              {state.layout.cols} x {state.layout.rows}
            </button>
          )}
        </>
      )}
      <span className="spacer" />
      <button type="button" className="ghost" title={t('setName')} onClick={onName}>
        {me.name || t('setName')}
      </button>
      <span className={'role' + (me.isGm ? ' is-gm' : '')}>{me.isGm ? t('gm') : t('player')}</span>
      {LOGOUT_URL && <a className="btn" href={LOGOUT_URL}>{t('logout')}</a>}
    </header>
  )
}
