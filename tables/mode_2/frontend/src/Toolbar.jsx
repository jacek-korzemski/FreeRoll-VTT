import { useEffect, useRef, useState } from 'react'
import { apiGet, IS_DEV, LOGOUT_URL } from './api.js'
import { t } from './i18n.js'
import PresetBar from './PresetBar.jsx'

function AddMenu({ widgets, isGm, meId, onAdd, toast }) {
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
            // singleton liczy sie osobno: MG wsrod widgetow stolu, gracz wsrod swoich (nie cudzych udostepnionych)
            const used = c.manifest.singleton && widgets.some((w) => w.src === c.src && (isGm ? !w.owner : w.owner === meId))
            return (
              <button
                type="button"
                key={c.src}
                disabled={used}
                onClick={() => { setOpen(false); onAdd(c.src, c.manifest) }}
              >
                {c.manifest.name}
                {c.manifest.singleton && <em className="badge">{t('singleton')}</em>}
                {isGm && c.manifest.gm_only && <em className="badge">{t('gmOnlyBadge')}</em>}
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
  me, account, state, apiStatus, apiFlash, hasLocal, onResetLocal,
  autoLayout, onToggleAuto, showHorizontal, horizontal, onToggleHorizontal,
  onAdd, onFiles, onGrid, onName, presetActions, toast,
}) {
  const name = (account && account.name) || me.name || ''
  return (
    <header className="toolbar">
      <strong className="brand">
        <svg className="brand-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
        FreeRoll
      </strong>
      <StatusDot status={apiStatus} flash={apiFlash} />
      {!me.spectator && <AddMenu widgets={state.widgets} isGm={me.isGm} meId={me.id} onAdd={onAdd} toast={toast} />}
      {me.isGm && (
        <>
          <button type="button" onClick={onFiles}>{t('files')}</button>
          <PresetBar state={state} actions={presetActions} />
        </>
      )}
      {!me.isGm && hasLocal && (
        <button type="button" onClick={onResetLocal} title={t('resetLayoutTitle')}>
          {me.spectator ? t('resetPlayerLayout') : t('resetLayout')}
        </button>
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
      {IS_DEV ? (
        <button type="button" className="ghost" title={t('setName')} onClick={onName}>
          {name || t('setName')}
        </button>
      ) : (
        <span className="who" title={t('name')}>{name || t('name')}</span>
      )}
      <span className={'role' + ((account && account.isGm) || me.isGm ? ' is-gm' : '')}>
        {me.spectator ? `${t('editing')}: ${me.name}` : (me.isGm ? t('gm') : t('player'))}
      </span>
      {LOGOUT_URL && <a className="btn" href={LOGOUT_URL}>{t('logout')}</a>}
    </header>
  )
}
