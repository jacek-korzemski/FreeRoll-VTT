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

function AddMenu({ widgets, isGm, meId, onAdd, toast }) {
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
    apiGet('widgets-list')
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
  }, [open, toast])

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

function GridNumber({ label, resetValue, increaseLabel, decreaseLabel, value, min, max, onEdit, onDraft, onCommit, onStep }) {
  return (
    <span className="grid-number">
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onFocus={() => onEdit(true)}
        onChange={(event) => onDraft(event.target.value)}
        onBlur={(event) => {
          onEdit(false)
          onCommit(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            event.currentTarget.value = String(resetValue)
            event.currentTarget.blur()
          }
        }}
      />
      <span className="grid-steppers">
        <button type="button" tabIndex="-1" aria-label={increaseLabel} onMouseDown={(event) => event.preventDefault()} onClick={() => onStep(1)}>▲</button>
        <button type="button" tabIndex="-1" aria-label={decreaseLabel} onMouseDown={(event) => event.preventDefault()} onClick={() => onStep(-1)}>▼</button>
      </span>
    </span>
  )
}

function GridSizeControl({ cols, rows, onCommit }) {
  const [draft, setDraft] = useState({ cols: String(cols), rows: String(rows) })
  const draftRef = useRef(draft)
  const propsRef = useRef({ cols, rows })
  const sentRef = useRef({ cols, rows })
  const followProps = useRef(false)
  const editingKey = useRef('')
  propsRef.current = { cols, rows }

  useEffect(() => {
    if (followProps.current) {
      followProps.current = false
      sentRef.current = { cols, rows }
      const next = { cols: String(cols), rows: String(rows) }
      draftRef.current = next
      setDraft(next)
      return
    }
    const key = editingKey.current
    if (key === 'cols' || key === 'rows') {
      const other = key === 'cols' ? 'rows' : 'cols'
      const serverOther = other === 'cols' ? cols : rows
      const sent = sentRef.current
      if (draftRef.current[other] === String(sent[other]) && sent[other] !== serverOther) {
        const next = { ...draftRef.current, [other]: String(serverOther) }
        draftRef.current = next
        sent[other] = serverOther
        setDraft(next)
      }
      return
    }
    if (sentRef.current.cols === cols && sentRef.current.rows === rows) {
      const next = { cols: String(cols), rows: String(rows) }
      if (draftRef.current.cols !== next.cols || draftRef.current.rows !== next.rows) {
        draftRef.current = next
        setDraft(next)
      }
    }
  }, [cols, rows])

  const limits = { cols: [4, 24], rows: [2, 24] }
  const clamp = (key, value) => Math.max(limits[key][0], Math.min(limits[key][1], value))
  const parseDraft = (key, raw) => {
    const value = String(raw).trim()
    if (!value) return NaN
    const number = Number(value)
    return Number.isFinite(number) ? clamp(key, Math.round(number)) : NaN
  }
  const rememberDraft = (next) => {
    draftRef.current = next
    setDraft(next)
  }
  const fieldValue = (key) => {
    const parsed = parseDraft(key, draftRef.current[key])
    return Number.isFinite(parsed) ? parsed : sentRef.current[key]
  }
  const publish = (next) => {
    rememberDraft({ cols: String(next.cols), rows: String(next.rows) })
    if (sentRef.current.cols === next.cols && sentRef.current.rows === next.rows) return
    const token = { cols: next.cols, rows: next.rows }
    sentRef.current = token
    Promise.resolve().then(() => onCommit(next.cols, next.rows)).catch(() => {
      if (sentRef.current !== token) return
      followProps.current = true
      const back = propsRef.current
      sentRef.current = { cols: back.cols, rows: back.rows }
      rememberDraft({ cols: String(back.cols), rows: String(back.rows) })
    })
  }
  const commit = (key, raw) => {
    const parsed = parseDraft(key, raw)
    if (!Number.isFinite(parsed)) {
      rememberDraft({ ...draftRef.current, [key]: String(sentRef.current[key]) })
      return
    }
    publish({
      cols: key === 'cols' ? parsed : fieldValue('cols'),
      rows: key === 'rows' ? parsed : fieldValue('rows'),
    })
  }
  const step = (key, delta) => {
    const next = { cols: fieldValue('cols'), rows: fieldValue('rows') }
    next[key] = clamp(key, fieldValue(key) + delta)
    publish(next)
  }
  const draftField = (key, value) => {
    rememberDraft({ ...draftRef.current, [key]: value })
  }

  return (
    <span className="grid-size" title={t('gridSize')}>
      <GridNumber
        label={t('gridCols')}
        resetValue={cols}
        increaseLabel={`${t('gridCols')} ${t('gridIncrease')}`}
        decreaseLabel={`${t('gridCols')} ${t('gridDecrease')}`}
        value={draft.cols}
        min={4}
        max={24}
        onEdit={(active) => { editingKey.current = active ? 'cols' : '' }}
        onDraft={(value) => draftField('cols', value)}
        onCommit={(value) => commit('cols', value)}
        onStep={(delta) => step('cols', delta)}
      />
      <span className="grid-x">×</span>
      <GridNumber
        label={t('gridRows')}
        resetValue={rows}
        increaseLabel={`${t('gridRows')} ${t('gridIncrease')}`}
        decreaseLabel={`${t('gridRows')} ${t('gridDecrease')}`}
        value={draft.rows}
        min={2}
        max={24}
        onEdit={(active) => { editingKey.current = active ? 'rows' : '' }}
        onDraft={(value) => draftField('rows', value)}
        onCommit={(value) => commit('rows', value)}
        onStep={(delta) => step('rows', delta)}
      />
    </span>
  )
}

export default function Toolbar({
  me, account, state, apiStatus, apiFlash, hasLocal, onResetLocal,
  autoLayout, onToggleAuto, onTidy, showHorizontal, horizontal, onToggleHorizontal,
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
      <button type="button" className="icon" title={t('tidy')} aria-label={t('tidy')} onClick={onTidy}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14.2 3.8 20.2 9.8" />
          <path d="M12.6 8.2 4.4 16.4c-.8.8-1.2 2.4-.6 3.4 1 .4 2.6-.1 3.4-.9l8.2-8.2" />
          <path d="M9.2 14.8 7.4 20.2" />
          <path d="M11.4 15.6 10.2 20.4" />
          <path d="M13.4 16.2 13.2 20.6" />
        </svg>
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
        <GridSizeControl cols={state.layout.cols} rows={state.layout.rows} onCommit={onGrid} />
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
