import { useRef, useState } from 'react'
import WidgetFrame from './WidgetFrame.jsx'
import { t } from './i18n.js'
import { placeWithPush, diffGrids } from './layout.js'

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
        <button type="button" title={t('minimize')} onClick={() => onMin(widget.id)}>{'\u2013'}</button>
        <button type="button" title={maximized ? t('restore') : t('maximize')} onClick={() => onMax(widget.id)}>
          {maximized ? '\u2750' : '\u25A1'}
        </button>
        {isGm && <button type="button" title={t('remove')} onClick={() => { if (window.confirm(t('removeConfirm'))) onRemove(widget.id) }}>{'\u2715'}</button>}
      </span>
    </div>
  )
}

/**
 * Pulpit. `grids` to mapa id -> faktyczne polozenie (u gracza moze byc lokalne).
 * Przeciaganie naglowka i uchwytow dziala zawsze; `onLayout([{id, grid}])` dostaje zmiany po puszczeniu myszy.
 */
export default function Desktop({
  state, isGm, hub, ui, grids, dragTargetId, interacting,
  onMin, onMax, onUpdate, onRemove, onLayout,
}) {
  const desktopRef = useRef(null)
  const [placing, setPlacing] = useState(null)
  const { cols, rows } = state.layout
  const board = state.widgets.filter((w) => !w.shelf)

  const startPlacement = (e, widget, mode) => {
    if (e.button !== undefined && e.button !== 0) return
    if (ui.max === widget.id) return
    const el = e.currentTarget
    const rect = desktopRef.current.getBoundingClientRect()
    const cellW = (rect.width - 12) / cols
    const cellH = (rect.height - 12) / rows
    const baseGrid = grids[widget.id]
    const items = board.map((w) => ({ id: w.id, grid: grids[w.id] || w.grid }))
    const base = {}
    items.forEach((it) => { base[it.id] = it.grid })
    const start = { x: e.clientX, y: e.clientY }
    let active = false
    // przy 'move' nie blokujemy domyslnego zachowania (dwuklik tytulu dziala, dopoki ruch < progu)
    // (a przechwycenie wskaznika dopiero po przekroczeniu progu, zeby nie zjadac klikniec)
    if (mode !== 'move') {
      e.preventDefault()
      try { el.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
    }

    const compute = (ev) => {
      const dc = Math.round((ev.clientX - start.x) / cellW)
      const dr = Math.round((ev.clientY - start.y) / cellH)
      let g = { ...baseGrid }
      if (mode === 'move') {
        g.c = Math.max(1, Math.min(cols - g.w + 1, g.c + dc))
        g.r = Math.max(1, Math.min(rows - g.h + 1, g.r + dr))
      } else {
        if (mode === 'resize' || mode === 'resize-e') g.w = Math.max(1, Math.min(cols - g.c + 1, g.w + dc))
        if (mode === 'resize' || mode === 'resize-s') g.h = Math.max(1, Math.min(rows - g.r + 1, g.h + dr))
      }
      const res = placeWithPush(items, widget.id, g, cols, rows)
      return { id: widget.id, grid: g, ok: res.ok, grids: res.grids }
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
      const changes = diffGrids(base, result.grids)
      if (changes.length) onLayout(changes)
    }
    const up = (ev) => finish(ev, true)
    const cancel = (ev) => finish(ev, false)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
  }

  const showGrid = !!placing
  const effective = (w) => {
    if (placing && placing.ok && placing.grids[w.id]) return placing.grids[w.id]
    return grids[w.id] || w.grid
  }

  return (
    <div
      ref={desktopRef}
      className={'desktop' + (showGrid ? ' is-editing' : '')}
      style={{ '--cols': cols, '--rows': rows }}
    >
      {showGrid && (
        <div className="grid-lines" aria-hidden="true">
          {Array.from({ length: cols * rows }, (_, i) => <i key={i} />)}
        </div>
      )}

      {board.length === 0 && <div className="desktop-empty">{isGm ? t('empty') : t('emptyPlayer')}</div>}

      {placing && (
        <div
          className={'placeholder' + (placing.ok ? '' : ' is-bad')}
          style={{ gridColumn: `${placing.grid.c} / span ${placing.grid.w}`, gridRow: `${placing.grid.r} / span ${placing.grid.h}` }}
        />
      )}

      {state.widgets.map((w) => {
        const minimized = !!ui.min[w.id] || !!w.shelf
        const maximized = ui.max === w.id && !w.shelf
        const g = effective(w)
        const style = maximized ? undefined : { gridColumn: `${g.c} / span ${g.w}`, gridRow: `${g.r} / span ${g.h}` }
        const cls = ['widget']
        if (minimized) cls.push('is-min')
        if (maximized) cls.push('is-max')
        if (isGm && !w.visible) cls.push('is-hidden')
        if (dragTargetId === w.id) cls.push('is-drop-target')
        if (placing && placing.id === w.id) cls.push(placing.ok ? 'is-placing' : 'is-placing-bad')
        return (
          <section key={w.id} className={cls.join(' ')} style={style} data-widget-shell={w.id}>
            <Chrome
              widget={w}
              isGm={isGm}
              maximized={maximized}
              onMin={onMin}
              onMax={onMax}
              onUpdate={onUpdate}
              onRemove={onRemove}
              onPlacementStart={startPlacement}
            />
            <div className="widget-body">
              <WidgetFrame widget={w} hub={hub} blocked={interacting || !!placing} />
              {!maximized && (
                <>
                  <div className="resize-handle rh-e" onPointerDown={(e) => startPlacement(e, w, 'resize-e')} />
                  <div className="resize-handle rh-s" onPointerDown={(e) => startPlacement(e, w, 'resize-s')} />
                  <div className="resize-handle rh-se" onPointerDown={(e) => startPlacement(e, w, 'resize')} />
                </>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}