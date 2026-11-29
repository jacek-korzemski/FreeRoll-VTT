import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import WidgetFrame from './WidgetFrame.jsx'
import { t } from './i18n.js'
import {
  placeWithPush, diffGrids, cellSize, boardSize, gridRect, gridExtent, paintedCols,
  CELL_TARGET, GRID_GAP, GRID_MAX,
} from './layout.js'

const DRAG_THRESHOLD = 4

function Chrome({ widget, isGm, maximized, onMin, onMax, onUpdate, onRemove, onPlacementStart }) {
  const canEditInfo = widget.editable
  return (
    <div
      className="widget-head is-draggable"
      onPointerDown={(e) => onPlacementStart(e, widget, 'move')}
    >
      <span
        className="widget-title"
        title={isGm ? t('rename') : undefined}
        onDoubleClick={isGm ? () => {
          const title = window.prompt(t('rename'), widget.title)
          if (title && title.trim()) onUpdate(widget.id, { title: title.trim() })
        } : undefined}
      >
        {widget.title}
        {isGm && !widget.visible && <em className="badge">{t('hiddenBadge')}</em>}
      </span>
      <span className="widget-buttons" onPointerDown={(e) => e.stopPropagation()}>
        {isGm ? (
          <>
            <button type="button" title={widget.visible ? t('show') : t('hide')} onClick={() => onUpdate(widget.id, { visible: !widget.visible })}>
              {widget.visible ? '\u{1F441}' : '\u{1F648}'}
            </button>
            <button type="button" title={widget.editable ? t('unlocked') : t('locked')} onClick={() => onUpdate(widget.id, { editable: !widget.editable })}>
              {widget.editable ? '\u{1F513}' : '\u{1F512}'}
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
        ) : (
          <span className="lock-info" title={canEditInfo ? t('unlockedInfo') : t('lockedInfo')}>
            {canEditInfo ? '\u{1F513}' : '\u{1F512}'}
          </span>
        )}
        <button type="button" title={t('minimize')} onClick={() => onMin(widget)}>{'\u2013'}</button>
          <button type="button" title={maximized ? t('restore') : t('maximize')} onClick={() => onMax(widget.id, widget)}>
          {maximized ? '\u2750' : '\u25A1'}
        </button>
        {isGm && <button type="button" title={t('remove')} onClick={() => { if (window.confirm(t('removeConfirm'))) onRemove(widget.id) }}>{'\u2715'}</button>}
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
  state, isGm, hub, ui, grids, displayGrids, allowGrowCols, autoLayout,
  dragTargetId, interacting, minimized = [], shelved = [],
  onMin, onRestore, onPlaceShelf, onMax, onUpdate, onRemove, onLayout,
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
    const el = document.querySelector(`[data-widget-shell="${id}"]`)
    zoomRef.current = el ? { id, from: el.getBoundingClientRect() } : null
    onMax(id)
  }

  useLayoutEffect(() => {
    const job = zoomRef.current
    if (!job || !job.from || job.from.width < 1) return undefined
    zoomRef.current = null
    const el = document.querySelector(`[data-widget-shell="${job.id}"]`)
    if (!el) return undefined
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return undefined
    const to = el.getBoundingClientRect()
    if (to.width < 1 || to.height < 1) return undefined
    const sx = job.from.width / to.width
    const sy = job.from.height / to.height
    el.classList.add('is-zoom')
    el.style.transition = 'none'
    el.style.transformOrigin = '0 0'
    el.style.transform = `translate(${job.from.left - to.left}px, ${job.from.top - to.top}px) scale(${sx}, ${sy})`
    void el.offsetWidth
    const raf1 = requestAnimationFrame(() => {
      el.style.transition = ''
      el.style.transform = ''
    })
    const done = (ev) => {
      if (ev && ev.propertyName && ev.propertyName !== 'transform') return
      el.classList.remove('is-zoom')
      el.style.transform = ''
      el.style.transformOrigin = ''
    }
    el.addEventListener('transitionend', done)
    const timer = setTimeout(done, 320)
    return () => {
      cancelAnimationFrame(raf1)
      clearTimeout(timer)
      el.removeEventListener('transitionend', done)
    }
  }, [ui.max])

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

  const cell = cellSize(viewW || (CELL_TARGET * cols), cols)
  const shown = (w) => (placing && placing.ok && placing.grids[w.id] ? placing.grids[w.id] : (displayGrids[w.id] || grids[w.id] || w.grid))
  const boardWidgets = state.widgets.filter((w) => !w.shelf && !ui.min[w.id])
  const baseExtent = gridExtent(
    Object.fromEntries(boardWidgets.map((w) => [w.id, shown(w)])),
    cols,
    rows,
  )
  const openCols = isGm ? paintedCols(viewW || (CELL_TARGET * cols), cell, cols) : cols
  const viewCols = Math.max(openCols, placing && placing.ok ? placing.extent.cols : baseExtent.cols)
  const viewRows = placing && placing.ok ? placing.extent.rows : baseExtent.rows
  const size = boardSize(viewCols, viewRows, cell)
  const step = cell + GRID_GAP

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
    const baseGrid = shown(widget)
    const items = state.widgets
      .filter((w) => !w.shelf && !ui.min[w.id])
      .map((w) => ({ id: w.id, grid: shown(w) }))
    const base = {}
    items.forEach((it) => { base[it.id] = it.grid })
    const start = { x: e.clientX, y: e.clientY, cell }
    let active = false
    const growRows = isGm && !autoLayout
    const growCols = isGm && allowGrowCols && !autoLayout
    const openCols = isGm ? paintedCols(viewW, cell, cols) : cols
    const maxC = growCols ? GRID_MAX : openCols
    const maxR = growRows ? GRID_MAX : rows
    if (mode !== 'move') {
      e.preventDefault()
      try { el.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
    }

    const compute = (ev) => {
      const dc = Math.round((ev.clientX - start.x) / (start.cell + GRID_GAP))
      const dr = Math.round((ev.clientY - start.y) / (start.cell + GRID_GAP))
      const g = { ...baseGrid }
      if (mode === 'move') {
        g.c = Math.max(1, Math.min(maxC - g.w + 1, g.c + dc))
        g.r = Math.max(1, Math.min(maxR - g.h + 1, g.r + dr))
      } else {
        if (mode === 'resize' || mode === 'resize-e') g.w = Math.max(2, Math.min(maxC - g.c + 1, g.w + dc))
        if (mode === 'resize' || mode === 'resize-s') g.h = Math.max(1, Math.min(maxR - g.r + 1, g.h + dr))
      }
      const res = placeWithPush(items, widget.id, g, maxC, rows)
      const extent = res.ok ? gridExtent(res.grids, cols, res.rows) : { cols, rows }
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
    const rect = gridRect(g, cell)
    const cls = ['widget']
    if (minimized) cls.push('is-min')
    if (maximized) cls.push('is-max')
    if (isGm && !w.visible) cls.push('is-hidden')
    if (dragTargetId === w.id) cls.push('is-drop-target')
    if (placing && placing.id === w.id) cls.push(placing.ok ? 'is-placing is-dragging' : 'is-placing-bad is-dragging')
    if (fresh[w.id]) cls.push('is-enter')
    if (conceal === w.id) cls.push('is-conceal')
    return (
      <section key={w.id} className={cls.join(' ')} style={maximized ? undefined : rect} data-widget-shell={w.id}>
        <Chrome
          widget={w}
          isGm={isGm}
          maximized={maximized}
          onMin={startMin}
          onMax={toggleMax}
          onUpdate={onUpdate}
          onRemove={onRemove}
          onPlacementStart={startPlacement}
        />
        <div className="widget-body">
          <WidgetFrame widget={w} hub={hub} blocked={interacting || !!placing} />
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
        style={{ width: size.width, height: size.height, '--step': step + 'px', '--pad': '6px' }}
      >
        {state.widgets.filter((w) => !w.shelf).length === 0 && leaving.length === 0 && (
          <div className="desktop-empty">{isGm ? t('empty') : t('emptyPlayer')}</div>
        )}
        {placing && (
          <div
            className={'placeholder' + (placing.ok ? '' : ' is-bad')}
            style={gridRect(placing.grid, cell)}
          />
        )}
        {state.widgets.map((w) => paint(w))}
        {leaving.map((w) => (
          <section key={'bye-' + w.id} className={'widget' + (leavingOn ? ' is-leaving' : '')} style={gridRect(w.grid, cell)}>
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
