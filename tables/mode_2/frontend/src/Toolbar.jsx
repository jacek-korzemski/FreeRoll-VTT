import { useEffect, useRef, useState } from 'react'
import { apiGet, LOGOUT_URL } from './api.js'
import { t } from './i18n.js'
import PresetBar from './PresetBar.jsx'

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

/** Kropka pollingu: zielona, gdy `check` przechodzi, czerwona, gdy nie. Mignieta przy kazdym ticku. */
function StatusDot({ status, flash }) {
  const [flashing, setFlashing] = useState(false)
  const prev = useRef(flash)
  useEffect(() => {
    if (prev.current === flash) return undefined
    prev.current = flash
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), 300)
    return () => clearTimeout(timer)
  }, [flash])
  return (
    <span
      className={`status-dot status-dot--${status}${flashing ? ' status-dot--flash' : ''}`}
      title={status === 'ok' ? t('connected') : t('connError')}
      role="status"
      aria-label={status === 'ok' ? t('connected') : t('connError')}
    />
  )
}

export default function Toolbar({
  me, state, apiStatus, apiFlash, hasLocal, onResetLocal,
  autoLayout, onToggleAuto, showHorizontal, horizontal, onToggleHorizontal,
  onAdd, onFiles, onGrid, onName, presetActions, toast,
}) {
  return (
    <header className="toolbar">
      <strong className="brand">{'\u{1F3B2}'} FreeRoll</strong>
      <StatusDot status={apiStatus} flash={apiFlash} />
      {me.isGm && (
        <>
          <AddMenu widgets={state.widgets} onAdd={onAdd} toast={toast} />
          <button type="button" onClick={onFiles}>{t('files')}</button>
          <PresetBar state={state} actions={presetActions} />
        </>
      )}
      {!me.isGm && hasLocal && (
        <button type="button" onClick={onResetLocal} title={t('resetLayoutTitle')}>{t('resetLayout')}</button>
      )}
      <button
        type="button"
        className={autoLayout ? 'primary' : ''}
        title={t('autoLayoutOn')}
        onClick={onToggleAuto}
      >
        {t('autoLayout')}
      </button>
      {showHorizontal && (
        <button
          type="button"
          className={horizontal ? 'primary' : ''}
          title={t('horizontalOn')}
          onClick={onToggleHorizontal}
        >
          {t('horizontal')}
        </button>
      )}
      <span className="spacer" />
      {me.isGm && (
        <button type="button" className="ghost" title={t('gridSize')} onClick={onGrid}>
          {state.layout.cols} x {state.layout.rows}
        </button>
      )}
      <button type="button" className="ghost" title={t('setName')} onClick={onName}>
        {me.name || t('setName')}
      </button>
      <span className={'role' + (me.isGm ? ' is-gm' : '')}>{me.isGm ? t('gm') : t('player')}</span>
      {LOGOUT_URL && <a className="btn" href={LOGOUT_URL}>{t('logout')}</a>}
    </header>
  )
}
