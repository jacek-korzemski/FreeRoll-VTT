import { Fragment, useEffect, useRef, useState } from 'react'
import { apiGet, IS_DEV, LOGOUT_URL } from './api.js'
import { t } from './i18n.js'
import PresetBar from './PresetBar.jsx'

/** Kolejnosc grup w menu + Widget. Brak albo nieznane `category` w manifeście = custom. */
const WIDGET_CATEGORIES = ['dice', 'handouts', 'session', 'comms', 'scene', 'sheets', 'draw']

function categoryId(entry) {
  const id = entry.manifest && entry.manifest.category
  return WIDGET_CATEGORIES.includes(id) ? id : 'custom'
}

/** Bez ogonkow, zeby „kosci” trafilo w „Kości” i „kością”. */
function fold(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
}

function widgetHay(entry) {
  const stem = String(entry.src || '')
    .replace(/^.*[:/]/, '')
    .replace(/\.html$/i, '')
    .replace(/[-_]/g, ' ')
  const cat = t('widgetCat_' + categoryId(entry))
  const gm = entry.manifest.gm_only ? t('gmOnlyBadge') : ''
  return fold(`${entry.manifest.name} ${stem} ${cat} ${gm}`)
}

/** Fragment nazwy albo pliku. Od 4 liter wystarczy wspolny poczatek slowa („kosci” ≈ „koscia”). */
function queryHits(hay, query) {
  const q = fold(query).trim()
  if (!q) return true
  const words = hay.split(/[^a-z0-9]+/).filter(Boolean)
  return q.split(/\s+/).every((part) => {
    if (hay.includes(part)) return true
    if (part.length < 4) return false
    const stem = part.slice(0, 4)
    return words.some((word) => word.length >= 4 && (word.startsWith(stem) || part.startsWith(word.slice(0, 4))))
  })
}

function byName(a, b) {
  return a.manifest.name.localeCompare(b.manifest.name, 'pl', { sensitivity: 'base' })
}

function AddMenu({ widgets, isGm, meId, listAs, onAdd, toast }) {
  const [open, setOpen] = useState(false)
  const [catalog, setCatalog] = useState([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [activeSrc, setActiveSrc] = useState('')
  const ref = useRef(null)
  const btnRef = useRef(null)
  const activeRef = useRef(null)
  const scrollRef = useRef(null)

  // singleton liczy sie osobno: MG wsrod widgetow stolu, gracz wsrod swoich (nie cudzych udostepnionych)
  const taken = (entry) => entry.manifest.singleton
    && widgets.some((w) => w.src === entry.src && (isGm ? !w.owner : w.owner === meId))

  const filtered = catalog
    .filter((entry) => queryHits(widgetHay(entry), query))
    .sort(byName)
  const groups = WIDGET_CATEGORIES.concat('custom')
    .map((id) => ({ id, items: filtered.filter((entry) => categoryId(entry) === id) }))
    .filter((group) => group.items.length > 0)
  const flat = groups.flatMap((group) => group.items)
  const listKey = flat.map((entry) => entry.src).join('\n')
  const resolved = flat.find((entry) => entry.src === activeSrc && !taken(entry))
    || flat.find((entry) => !taken(entry))
    || null
  const resolvedSrc = resolved ? resolved.src : ''

  useEffect(() => {
    if (!open) return undefined
    let cancel = false
    setLoading(true)
    apiGet('widgets-list', listAs ? { as: listAs } : {})
      .then((r) => { if (!cancel) setCatalog(r.widgets || []) })
      .catch((e) => { if (!cancel) toast(e.message) })
      .finally(() => { if (!cancel) setLoading(false) })
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => {
      cancel = true
      window.removeEventListener('pointerdown', close)
    }
  }, [open, toast, listAs])

  useEffect(() => {
    const row = activeRef.current
    const box = scrollRef.current
    if (!row || !box) return
    const rowTop = row.offsetTop
    const rowBottom = rowTop + row.offsetHeight
    if (rowTop < box.scrollTop) box.scrollTop = rowTop
    else if (rowBottom > box.scrollTop + box.clientHeight) box.scrollTop = rowBottom - box.clientHeight
  }, [resolvedSrc, listKey])

  const closeMenu = (restoreFocus) => {
    setOpen(false)
    if (restoreFocus) btnRef.current?.focus()
  }

  const pick = (entry) => {
    if (!entry || taken(entry)) return
    setOpen(false)
    onAdd(entry.src, entry.manifest)
  }

  const moveActive = (dir) => {
    if (!flat.length) return
    let index = flat.findIndex((entry) => entry.src === resolvedSrc)
    if (index < 0) index = dir > 0 ? -1 : 0
    for (let n = 0; n < flat.length; n += 1) {
      index = (index + dir + flat.length) % flat.length
      if (!taken(flat[index])) {
        setActiveSrc(flat[index].src)
        return
      }
    }
  }

  const onSearchKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (query) setQuery('')
      else closeMenu(true)
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveActive(e.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      pick(resolved)
    }
  }

  const renderItem = (entry) => {
    const used = taken(entry)
    const active = entry.src === resolvedSrc
    return (
      <button
        type="button"
        key={entry.src}
        disabled={used}
        ref={active ? activeRef : null}
        className={active ? 'is-active' : ''}
        onMouseEnter={() => { if (!used) setActiveSrc(entry.src) }}
        onClick={() => pick(entry)}
      >
        {entry.manifest.name}
        {entry.manifest.singleton && <em className="badge">{t('singleton')}</em>}
        {isGm && entry.manifest.gm_only && <em className="badge">{t('gmOnlyBadge')}</em>}
        {entry.origin === 'file' && <em className="badge">files/</em>}
      </button>
    )
  }

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className="primary"
        ref={btnRef}
        aria-expanded={open}
        onClick={() => {
          setQuery('')
          setActiveSrc('')
          setOpen((o) => !o)
        }}
      >
        {t('addWidget')}
      </button>
      {open && (
        <div className="menu-list" role="dialog" aria-label={t('addWidget')}>
          <div className="menu-search">
            <input
              type="search"
              autoFocus
              value={query}
              placeholder={t('widgetSearch')}
              aria-label={t('widgetSearch')}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
            />
          </div>
          <div className="menu-scroll" ref={scrollRef} aria-busy={loading}>
            {!loading && flat.length === 0 && <div className="menu-empty">{t('widgetNoMatch')}</div>}
            {groups.map((group) => (
              <Fragment key={group.id}>
                <div className="menu-label">{t('widgetCat_' + group.id)}</div>
                {group.items.map(renderItem)}
              </Fragment>
            ))}
          </div>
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

function TableSwitch({ profiles, watchPid, onWatch, onRemove }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="table-switch" ref={ref}>
      <button type="button" className={!watchPid ? 'is-on' : ''} onClick={() => { setOpen(false); onWatch(null) }}>
        {t('myTable')}
      </button>
      <span className="table-switch-sep" aria-hidden="true" />
      <button
        type="button"
        className={'list-btn' + (watchPid ? ' is-on' : '') + (open ? ' is-open' : '')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
      >
        {t('playerList')}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div className="table-switch-menu" role="menu" aria-label={t('playerList')}>
          {profiles.length === 0 && <div className="menu-empty">{t('noPlayers')}</div>}
          {profiles.map((p) => (
            <div className="table-switch-row" key={p.pid}>
              <button
                type="button"
                role="menuitem"
                className={watchPid === p.pid ? 'is-active' : ''}
                onClick={() => { setOpen(false); onWatch(p.pid) }}
              >
                <i className={'tab-dot' + (p.online ? ' is-on' : '')} />
                <span>{p.name || p.pid}</span>
              </button>
              {!p.online && !p.gm && (
                <button
                  type="button"
                  className="tab-x"
                  title={t('removePlayer')}
                  onClick={() => onRemove(p.pid)}
                >
                  {'\u00d7'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Toolbar({
  me, account, state, apiStatus, apiFlash, hasLocal, onResetLocal,
  profiles, watchPid, onWatch, onRemovePlayer,
  onAdd, onFiles, onName, presetActions, toast,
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
      {(!me.spectator || me.realGm) && (
        <AddMenu
          widgets={state.widgets}
          isGm={!!me.isGm}
          meId={me.id}
          listAs={me.spectator ? me.id : ''}
          onAdd={onAdd}
          toast={toast}
        />
      )}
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
      {account && account.isGm && (
        <TableSwitch profiles={profiles || []} watchPid={watchPid} onWatch={onWatch} onRemove={onRemovePlayer} />
      )}
      <span className="spacer" />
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
