import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import WidgetFrame from './WidgetFrame.jsx'
import { t } from './i18n.js'
import {
  placeWithPush, diffGrids, boardSize, gridRect, gridExtent, boardCols,
  CELL, GRID_PAD, GRID_MAX_ROWS, MIN_W, MIN_H,
} from './layout.js'

const DRAG_THRESHOLD = 4
const ZOOM_MS = 280
const ZOOM_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

function rectOf(el) {
  const r = el.getBoundingClientRect()
  if (r.width < 1 || r.height < 1) return null
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

// Jedna warstwa GPU: rozmiar layoutu zmienia się od razu, a klatki lecą tylko na transform.
function startZoom(el, from) {
  const to = rectOf(el)
  if (!to) return null
  const sx = from.width / to.width
  const sy = from.height / to.height
  const dx = from.left - to.left
  const dy = from.top - to.top
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.004 && Math.abs(sy - 1) < 0.004) return null
  return el.animate(
    [
      { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { id: 'widget-zoom', duration: ZOOM_MS, easing: ZOOM_EASE, fill: 'backwards' },
  )
}

function IconEye({ off }) {
  return off ? (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function IconLock({ locked }) {
  return locked ? (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ) : (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </svg>
  )
}

/** Oko własnego widgetu z menu: prywatny / pokaz MG / pokaz wszystkim. MG też może zmieniać udostępnienie. */
function ShareMenu({ mode, onShare }) {
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)
  const listRef = useRef(null)
  const open = !!pos
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if ((btnRef.current && btnRef.current.contains(e.target)) || (listRef.current && listRef.current.contains(e.target))) return
      setPos(null)
    }
    const hide = () => setPos(null)
    window.addEventListener('pointerdown', close)
    window.addEventListener('resize', hide)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('resize', hide)
      window.removeEventListener('scroll', hide, true)
    }
  }, [open])
  const toggle = () => {
    if (open) { setPos(null); return }
    const r = btnRef.current.getBoundingClientRect()
    setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) })
  }
  const options = [
    ['', t('sharePrivate')],
    ['gm', t('shareGm')],
    ['all', t('shareAll')],
  ]
  // Menu idzie do body: .widget ma overflow: hidden i uciąłoby listę.
  return (
    <span className="share-menu">
      <button
        type="button"
        ref={btnRef}
        className={'wb-share' + (mode ? ' is-on' : '')}
        title={t('shareMenu')}
        onClick={toggle}
      >
        <IconEye off={!mode} />
      </button>
      {open && createPortal(
        <div className="share-menu-list" ref={listRef} style={{ top: pos.top, right: pos.right }}>
          {options.map(([m, label]) => (
            <button
              type="button"
              key={m || 'private'}
              className={mode === m ? 'is-on' : ''}
              onClick={() => { setPos(null); if (mode !== m) onShare(m) }}
            >
              {label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </span>
  )
}

function Chrome({ widget, isGm, me, ownerName, maximized, floating, onMin, onMax, onFloat, onUpdate, onRemove, onShare, onPlacementStart }) {
  const canEditInfo = widget.editable
  // własny widget gracza: zamknięcie, tytuł i oko udostępniania, bez oka widoczności, kłódki i aliasu.
  // Cudzy udostępniony widget: tylko podgląd i plakietka właściciela.
  const own = !!widget.owner && widget.owner === (me && me.id)
  const foreign = !!widget.owner && !own
  const share = widget.share || ''
  const canRename = isGm || own
  const shareBadge = share === 'gm' ? t('sharedGmBadge') : share === 'all' ? t('sharedAllBadge') : ''
  return (
    <div
      className="widget-head is-draggable"
      onPointerDown={(e) => onPlacementStart(e, widget, 'move')}
    >
      <span
        className="widget-title"
        title={canRename ? t('rename') : undefined}
        onDoubleClick={canRename ? () => {
          const title = window.prompt(t('rename'), widget.title)
          if (title && title.trim()) onUpdate(widget.id, { title: title.trim() })
        } : undefined}
      >
        <span className="widget-title-text">{widget.title}</span>
        {isGm && !widget.owner && !widget.visible && <em className="badge">{t('hiddenBadge')}</em>}
        {own && !shareBadge && <em className="badge" title={t('ownWidgetInfo')}>{t('ownBadge')}</em>}
        {own && shareBadge && <em className="badge is-share" title={t('ownWidgetInfo')}>{shareBadge}</em>}
        {foreign && <em className="badge is-share" title={t('foreignWidgetInfo').replace('{name}', ownerName || t('player'))}>{ownerName || t('player')}</em>}
      </span>
      <span className="widget-buttons" onPointerDown={(e) => e.stopPropagation()}>
        {isGm && !widget.owner && (
          <>
            <button
              type="button"
              className={'wb-eye' + (!widget.visible ? ' is-off' : '')}
              title={widget.visible ? t('show') : t('hide')}
              onClick={() => onUpdate(widget.id, { visible: !widget.visible })}
            >
              <IconEye off={!widget.visible} />
            </button>
            <button
              type="button"
              className={'wb-lock' + (!widget.editable ? ' is-locked' : '')}
              title={widget.editable ? t('unlocked') : t('locked')}
              onClick={() => onUpdate(widget.id, { editable: !widget.editable })}
            >
              <IconLock locked={!widget.editable} />
            </button>
            <button
              type="button"
              title={t('alias') + ': ' + widget.alias}
              onClick={() => {
                const alias = window.prompt(t('alias'), widget.alias)
                if (alias && alias.trim()) onUpdate(widget.id, { alias: alias.trim() })
              }}
            >
              @
            </button>
          </>
        )}
        {!isGm && !widget.owner && (
          <span className={'lock-info' + (!canEditInfo ? ' is-locked' : '')} title={canEditInfo ? t('unlockedInfo') : t('lockedInfo')}>
            <IconLock locked={!canEditInfo} />
          </span>
        )}
        {!!widget.owner && (own || isGm) && (
          <ShareMenu mode={share} onShare={(m) => onShare(widget.id, m)} />
        )}
        <button
          type="button"
          className={floating ? 'primary' : ''}
          title={floating ? t('floatOff') : t('float')}
          onClick={() => onFloat(widget.id)}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="8" width="12" height="12" rx="1" />
            <rect x="9" y="4" width="12" height="12" rx="1" />
          </svg>
        </button>
        <button type="button" title={t('minimize')} onClick={() => onMin(widget)}>{'\u2013'}</button>
        <button type="button" title={maximized ? t('restore') : t('maximize')} onClick={() => onMax(widget.id, widget)}>
          {maximized ? '\u2750' : '\u25A1'}
        </button>
        {canRename && <button type="button" className="wb-close" title={t('remove')} onClick={() => { if (window.confirm(t('removeConfirm'))) onRemove(widget.id) }}>{'\u2715'}</button>}
      </span>
    </div>
  )
}

function Flyer({ fly }) {
  if (!fly) return null
  const box = fly.phase ? fly.to : fly.from
  return (
    <div className={'widget-flyer' + (fly.phase ? ' is-go' : '')} style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
      {fly.title}
    </div>
  )
}

/**
 * Pulpit. `grids` to mapa id -> pozycja zapisana (u gracza moze byc lokalna).
 * `displayGrids` to pozycje na ekranie (przy auto-ukladzie zagęszczone).
 */
export default function Desktop({
  state, isGm, me, mutate, pickAsset, hub, ui, grids, displayGrids, autoLayout,
  dragTargetId, interacting, minimized = [], shelved = [],
  onMin, onRestore, onPlaceShelf, onMax, onUpdate, onRemove, onShare, onLayout,
  onViewWidth, onRaise, onToggleFloat, onFloatChange,
}) {
  const scrollRef = useRef(null)
  const [viewW, setViewW] = useState(0)
  const [placing, setPlacing] = useState(null)
  const [live, setLive] = useState(false)
  const [fresh, setFresh] = useState({})
  const [leaving, setLeaving] = useState([])
  const [leavingOn, setLeavingOn] = useState(false)
  const [fly, setFly] = useState(null)
  const [conceal, setConceal] = useState(null)
  const known = useRef(new Set())
  const prevWidgets = useRef(state.widgets)
  const gridsRef = useRef(grids)
  const pendingFly = useRef(null)
  const zoomRef = useRef(null)
  const [zooming, setZooming] = useState([])
  const panRef = useRef(null)
  const idsKey = state.widgets.map((w) => w.id).join('|')
  const { cols, rows } = state.layout

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const apply = () => setViewW(el.clientWidth)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (onViewWidth) onViewWidth(viewW)
  }, [viewW, onViewWidth])

  useEffect(() => {
    const id = requestAnimationFrame(() => setLive(true))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const ids = state.widgets.map((w) => w.id)
    const born = ids.filter((id) => !known.current.has(id))
    const first = known.current.size === 0
    ids.forEach((id) => known.current.add(id))
    if (first || !born.length) return undefined
    setFresh(Object.fromEntries(born.map((id) => [id, true])))
    const timer = setTimeout(() => setFresh({}), 280)
    return () => clearTimeout(timer)
  }, [state.widgets])

  useEffect(() => {
    const prev = prevWidgets.current
    const lastGrids = gridsRef.current
    const ids = new Set(state.widgets.map((w) => w.id))
    const gone = prev.filter((w) => !ids.has(w.id))
    prevWidgets.current = state.widgets
    if (!gone.length) return undefined
    setLeaving(gone.map((w) => ({ ...w, grid: lastGrids[w.id] || w.grid })))
    setLeavingOn(false)
    const raf = requestAnimationFrame(() => setLeavingOn(true))
    const timer = setTimeout(() => setLeaving([]), 220)
    return () => { cancelAnimationFrame(raf); clearTimeout(timer) }
  }, [idsKey])

  useEffect(() => { gridsRef.current = grids })

  useLayoutEffect(() => {
    const job = pendingFly.current
    if (!job) return
    pendingFly.current = null
    const dest = document.querySelector(job.dest)
    const to = dest
      ? dest.getBoundingClientRect()
      : { left: job.from.left, top: window.innerHeight - 40, width: 120, height: 28 }
    setFly({ title: job.title, from: job.from, to, phase: false })
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setFly((f) => (f ? { ...f, phase: true } : f)))
    })
    const timer = setTimeout(() => { setFly(null); setConceal(null) }, 280)
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearTimeout(timer) }
  }, [ui.min, ui.max])

  const toggleMax = (id) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      zoomRef.current = null
      setZooming((cur) => (cur.length ? [] : cur))
      onMax(id)
      return
    }
    const jobs = []
    const capture = (wid) => {
      const el = document.querySelector(`[data-widget-shell="${wid}"]`)
      const from = el ? rectOf(el) : null
      if (from) jobs.push({ id: wid, from })
    }
    if (ui.max && ui.max !== id) capture(ui.max)
    capture(id)
    zoomRef.current = jobs
    setZooming(jobs.map((job) => job.id))
    onMax(id)
  }

  useLayoutEffect(() => {
    if (!zooming.length) return undefined
    const jobs = zoomRef.current
    if (!jobs || !jobs.length) {
      setZooming([])
      return undefined
    }
    zoomRef.current = null
    const anims = []
    let pending = 0
    const doneOne = () => {
      pending -= 1
      if (pending <= 0) setZooming([])
    }
    jobs.forEach((job) => {
      const el = document.querySelector(`[data-widget-shell="${job.id}"]`)
      if (!el) return
      const anim = startZoom(el, job.from)
      if (!anim) return
      anims.push(anim)
      pending += 1
      const finish = () => {
        if (anim._zoomDone) return
        anim._zoomDone = true
        doneOne()
      }
      anim.onfinish = finish
      anim.oncancel = finish
    })
    if (!pending) {
      setZooming([])
      return undefined
    }
    return () => {
      anims.forEach((anim) => {
        anim.onfinish = null
        anim.oncancel = null
        anim.cancel()
      })
    }
  }, [ui.max, zooming])

  useEffect(() => {
    const root = scrollRef.current
    if (!root) return undefined
    const inside = (x, y) => {
      const box = root.getBoundingClientRect()
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
    }
    // Pozycja kursora to screenX/screenY: nie zależy od scrolla ani od ramki iframe.
    // (clientX w iframe zmienia się razem z przesuwaniem planszy i robi pętlę zwrotną.)
    // Ruch liczony od punktu startu: treść zostaje pod kursorem jak przy chwyceniu.
    const start = (x, y) => {
      panRef.current = { x, y, left: root.scrollLeft, top: root.scrollTop }
      root.classList.add('is-panning')
    }
    const move = (x, y) => {
      const pan = panRef.current
      if (!pan) return
      root.scrollLeft = pan.left - (x - pan.x)
      root.scrollTop = pan.top - (y - pan.y)
    }
    const end = () => {
      if (!panRef.current) return
      panRef.current = null
      root.classList.remove('is-panning')
    }
    const down = (e) => {
      if (e.button !== 1) return
      if (!inside(e.clientX, e.clientY)) return
      e.preventDefault()
      start(e.screenX, e.screenY)
    }
    const onMouseDown = (e) => {
      if (e.button !== 1) return
      if (!inside(e.clientX, e.clientY)) return
      e.preventDefault()
    }
    const onMove = (e) => {
      if (!panRef.current) return
      // Kółko puszczone poza oknem albo zgubiony 'end' z iframe.
      if (!(e.buttons & 4)) end()
      else move(e.screenX, e.screenY)
    }
    const onUp = (e) => { if (e.button === 1) end() }
    const aux = (e) => {
      if (e.button !== 1) return
      e.preventDefault()
      end()
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('mousedown', onMouseDown, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('blur', end)
    window.addEventListener('auxclick', aux, true)
    hub.setPanHandler((m) => {
      if (m.phase === 'start') start(m.x, m.y)
      else if (m.phase === 'move') move(m.x, m.y)
      else end()
    })
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('mousedown', onMouseDown, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('blur', end)
      window.removeEventListener('auxclick', aux, true)
      hub.setPanHandler(null)
    }
  }, [hub])

  const fit = boardCols(viewW)
  const shown = (w) => (placing && placing.ok && placing.grids && placing.grids[w.id] ? placing.grids[w.id] : (displayGrids[w.id] || grids[w.id] || w.grid))
  const boardWidgets = state.widgets.filter((w) => !w.shelf && !ui.min[w.id] && !(ui.float && ui.float[w.id]))
  const baseExtent = gridExtent(
    Object.fromEntries(boardWidgets.map((w) => [w.id, shown(w)])),
    1,
    1,
  )
  const viewCols = fit || cols
  const viewRows = Math.max(1, placing && placing.ok && placing.extent ? placing.extent.rows : baseExtent.rows)
  const size = boardSize(viewCols, viewRows)
  const step = CELL

  const startMin = (widget) => {
    const el = document.querySelector(`[data-widget-shell="${widget.id}"]`)
    const from = el ? el.getBoundingClientRect() : null
    onMin(widget.id)
    if (from) pendingFly.current = { title: widget.title, from, dest: `[data-dock="${widget.id}"]` }
  }

  const startRestore = (widget) => {
    const pill = document.querySelector(`[data-dock="${widget.id}"]`)
    const from = pill ? pill.getBoundingClientRect() : null
    setConceal(widget.id)
    onRestore(widget.id)
    if (from) pendingFly.current = { title: widget.title, from, dest: `[data-widget-shell="${widget.id}"]` }
  }

  const startPlacement = (e, widget, mode) => {
    if (e.button !== undefined && e.button !== 0) return
    if (ui.max === widget.id) return
    const el = e.currentTarget
    if (onRaise) onRaise(widget.id)
    const floated = ui.float && ui.float[widget.id]
    const baseGrid = shown(widget)
    const items = state.widgets
      .filter((w) => !w.shelf && !ui.min[w.id] && !(ui.float && ui.float[w.id]))
      .map((w) => ({ id: w.id, grid: shown(w) }))
    const base = {}
    items.forEach((it) => { base[it.id] = it.grid })
    const start = { x: e.clientX, y: e.clientY }
    let active = false
    const growRows = !autoLayout
    const maxC = boardCols(viewW) || cols
    const maxR = growRows ? GRID_MAX_ROWS : rows
    if (mode !== 'move') {
      e.preventDefault()
      try { el.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
    }

    const compute = (ev) => {
      if (floated) {
        const dx = ev.clientX - start.x
        const dy = ev.clientY - start.y
        const next = { ...floated }
        if (mode === 'move') {
          next.x = Math.max(0, floated.x + dx)
          next.y = Math.max(0, floated.y + dy)
        } else {
          if (mode === 'resize' || mode === 'resize-e') next.w = Math.max(MIN_W * CELL, floated.w + dx)
          if (mode === 'resize' || mode === 'resize-s') next.h = Math.max(MIN_H * CELL, floated.h + dy)
        }
        return { id: widget.id, float: next, ok: true, grids: base, extent: { cols: maxC, rows: viewRows } }
      }
      const dc = Math.round((ev.clientX - start.x) / CELL)
      const dr = Math.round((ev.clientY - start.y) / CELL)
      const g = { ...baseGrid }
      if (mode === 'move') {
        g.c = Math.max(1, Math.min(maxC - g.w + 1, g.c + dc))
        g.r = Math.max(1, Math.min(maxR - g.h + 1, g.r + dr))
      } else {
        if (mode === 'resize' || mode === 'resize-e') g.w = Math.max(MIN_W, Math.min(maxC - g.c + 1, g.w + dc))
        if (mode === 'resize' || mode === 'resize-s') g.h = Math.max(MIN_H, Math.min(maxR - g.r + 1, g.h + dr))
      }
      const res = placeWithPush(items, widget.id, g, maxC, rows)
      const extent = res.ok ? gridExtent(res.grids, maxC, res.rows) : { cols: maxC, rows }
      return { id: widget.id, grid: g, ok: res.ok, grids: res.ok ? res.grids : base, extent }
    }

    const move = (ev) => {
      if (!active) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_THRESHOLD) return
        active = true
        if (mode === 'move') {
          try { el.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
        }
      }
      setPlacing(compute(ev))
    }
    const finish = (ev, commit) => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      try { el.releasePointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      setPlacing(null)
      if (!commit || !active) return
      const result = compute(ev)
      if (!result.ok) return
      if (result.float) {
        if (onFloatChange) onFloatChange(widget.id, result.float)
        return
      }
      if (autoLayout) {
        onLayout([{ id: widget.id, grid: result.grid }])
        return
      }
      const changes = diffGrids(base, result.grids)
      const layoutSize = isGm && (result.extent.cols !== cols || result.extent.rows !== rows) ? result.extent : null
      if (changes.length || layoutSize) onLayout(changes, layoutSize)
    }
    const up = (ev) => finish(ev, true)
    const cancel = (ev) => finish(ev, false)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
  }

  const paint = (w, extra) => {
    const minimized = !!ui.min[w.id] || !!w.shelf
    const maximized = ui.max === w.id && !w.shelf
    const g = extra || shown(w)
    const liveFloat = placing && placing.id === w.id && placing.float
      ? placing.float
      : (ui.float && ui.float[w.id])
    const rect = liveFloat
      ? { left: liveFloat.x, top: liveFloat.y, width: liveFloat.w, height: liveFloat.h }
      : gridRect(g)
    const z = Math.max(1, (ui.z && ui.z[w.id]) || 1)
    const cls = ['widget']
    if (liveFloat) cls.push('is-float')
    if (minimized) cls.push('is-min')
    if (maximized) cls.push('is-max')
    if (isGm && !w.visible) cls.push('is-hidden')
    // złoto: widget pokazany przez MG (w widoku gracza); zieleń: widget udostępniony przez gracza
    if (!isGm && !w.owner) cls.push('is-gm-shared')
    if (w.owner && w.share) cls.push('is-player-shared')
    if (dragTargetId === w.id) cls.push('is-drop-target')
    if (placing && placing.id === w.id) cls.push(placing.ok ? 'is-placing is-dragging' : 'is-placing-bad is-dragging')
    if (fresh[w.id]) cls.push('is-enter')
    if (conceal === w.id) cls.push('is-conceal')
    if (zooming.includes(w.id)) cls.push('is-zoom')
    const ownerName = w.owner ? ((state.players || []).find((p) => p.id === w.owner) || {}).name || '' : ''
    return (
      <section key={w.id} className={cls.join(' ')} style={maximized ? undefined : { ...rect, zIndex: z }} data-widget-shell={w.id}>
        <Chrome
          widget={w}
          isGm={isGm}
          me={me}
          ownerName={ownerName}
          floating={!!liveFloat}
          maximized={maximized}
          onMin={startMin}
          onMax={toggleMax}
          onFloat={onToggleFloat}
          onUpdate={onUpdate}
          onRemove={onRemove}
          onShare={onShare}
          onPlacementStart={startPlacement}
        />
        <div className="widget-body">
          <WidgetFrame widget={w} hub={hub} blocked={interacting || !!placing} me={me} mutate={mutate} pickAsset={pickAsset} />
          {!maximized && !minimized && (
            <>
              <div className="resize-handle rh-e" onPointerDown={(e) => startPlacement(e, w, 'resize-e')} />
              <div className="resize-handle rh-s" onPointerDown={(e) => startPlacement(e, w, 'resize-s')} />
              <div className="resize-handle rh-se" onPointerDown={(e) => startPlacement(e, w, 'resize')} />
            </>
          )}
        </div>
      </section>
    )
  }

  return (
    <>
    <div ref={scrollRef} className="desktop-scroll">
      <div
        className={'desktop' + (live ? ' is-live' : '') + (placing ? ' is-editing' : '')}
        style={{ width: size.width, height: size.height, '--step': step + 'px', '--pad': GRID_PAD + 'px' }}
      >
        {state.widgets.filter((w) => !w.shelf).length === 0 && leaving.length === 0 && (
          <div className="desktop-empty">{isGm ? t('empty') : t('emptyPlayer')}</div>
        )}
        {placing && placing.grid && (
          <div
            className={'placeholder' + (placing.ok ? '' : ' is-bad')}
            style={placing.float
              ? { left: placing.float.x, top: placing.float.y, width: placing.float.w, height: placing.float.h }
              : gridRect(placing.grid)}
          />
        )}
        {state.widgets.map((w) => paint(w))}
        {leaving.map((w) => (
          <section key={'bye-' + w.id} className={'widget' + (leavingOn ? ' is-leaving' : '')} style={gridRect(w.grid)}>
            <div className="widget-head"><span className="widget-title">{w.title}</span></div>
          </section>
        ))}
      </div>
      <Flyer fly={fly} />
    </div>
      {(minimized.length > 0 || shelved.length > 0) && (
        <footer className="dock">
          {minimized.map((w) => (
            <button type="button" key={w.id} className="pill" data-dock={w.id} onClick={() => startRestore(w)} title={t('restore')}>
              {w.title}
            </button>
          ))}
          {shelved.map((w) => (
            <button type="button" key={w.id} className="pill is-shelf" onClick={() => onPlaceShelf(w.id)} title={t('placeOnBoard')}>
              {w.title}
            </button>
          ))}
        </footer>
      )}
    </>
  )
}
