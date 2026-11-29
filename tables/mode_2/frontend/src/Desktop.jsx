import { useRef, useState } from 'react'
import WidgetFrame from './WidgetFrame.jsx'
import { t } from './i18n.js'

function overlaps(a, b) {
  return a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h
}

function Chrome({ widget, isGm, minimized, maximized, onMin, onMax, onUpdate, onRemove, editLayout, onPlacementStart }) {
  const canEditInfo = widget.editable
  return (
    <div
      className={'widget-head' + (editLayout ? ' is-draggable' : '')}
      onPointerDown={editLayout ? (e) => onPlacementStart(e, widget, 'move') : undefined}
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

export default function Desktop({
  state, isGm, hub, ui, editLayout, dragTargetId, interacting,
  onMin, onMax, onUpdate, onRemove,
}) {
  const desktopRef = useRef(null)
  const [placing, setPlacing] = useState(null)
  const { cols, rows } = state.layout

  const startPlacement = (e, widget, mode) => {
    if (!isGm || !editLayout || ui.max === widget.id) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const rect = desktopRef.current.getBoundingClientRect()
    const cellW = (rect.width - 12) / cols
    const cellH = (rect.height - 12) / rows
    const start = { x: e.clientX, y: e.clientY, grid: { ...widget.grid } }
    const others = state.widgets.filter((w) => w.id !== widget.id).map((w) => w.grid)

    const compute = (ev) => {
      const dc = Math.round((ev.clientX - start.x) / cellW)
      const dr = Math.round((ev.clientY - start.y) / cellH)
      let g
      if (mode === 'move') {
        g = {
          ...start.grid,
          c: Math.max(1, Math.min(cols - start.grid.w + 1, start.grid.c + dc)),
          r: Math.max(1, Math.min(rows - start.grid.h + 1, start.grid.r + dr)),
        }
      } else {
        g = {
          ...start.grid,
          w: Math.max(1, Math.min(cols - start.grid.c + 1, start.grid.w + dc)),
          h: Math.max(1, Math.min(rows - start.grid.r + 1, start.grid.h + dr)),
        }
      }
      return { id: widget.id, grid: g, valid: !others.some((o) => overlaps(g, o)) }
    }

    const move = (ev) => setPlacing(compute(ev))
    const up = (ev) => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      const result = compute(ev)
      setPlacing(null)
      const g = result.grid
      const changed = g.c !== start.grid.c || g.r !== start.grid.r || g.w !== start.grid.w || g.h !== start.grid.h
      if (result.valid && changed) onUpdate(widget.id, { grid: g })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    setPlacing(compute(e))
  }

  const visibleCount = state.widgets.length

  return (
    <div
      ref={desktopRef}
      className={'desktop' + (editLayout ? ' is-editing' : '')}
      style={{ '--cols': cols, '--rows': rows }}
    >
      {editLayout && (
        <div className="grid-lines" aria-hidden="true">
          {Array.from({ length: cols * rows }, (_, i) => <i key={i} />)}
        </div>
      )}

      {visibleCount === 0 && <div className="desktop-empty">{isGm ? t('empty') : t('emptyPlayer')}</div>}

      {state.widgets.map((w) => {
        const minimized = !!ui.min[w.id]
        const maximized = ui.max === w.id
        const g = placing && placing.id === w.id ? placing.grid : w.grid
        const style = maximized ? undefined : { gridColumn: `${g.c} / span ${g.w}`, gridRow: `${g.r} / span ${g.h}` }
        const cls = ['widget']
        if (minimized) cls.push('is-min')
        if (maximized) cls.push('is-max')
        if (isGm && !w.visible) cls.push('is-hidden')
        if (dragTargetId === w.id) cls.push('is-drop-target')
        if (placing && placing.id === w.id) cls.push(placing.valid ? 'is-placing' : 'is-placing-bad')
        return (
          <section key={w.id} className={cls.join(' ')} style={style} data-widget-shell={w.id}>
            <Chrome
              widget={w}
              isGm={isGm}
              minimized={minimized}
              maximized={maximized}
              onMin={onMin}
              onMax={onMax}
              onUpdate={onUpdate}
              onRemove={onRemove}
              editLayout={editLayout && isGm && !maximized}
              onPlacementStart={startPlacement}
            />
            <div className="widget-body">
              <WidgetFrame widget={w} hub={hub} blocked={interacting || (editLayout && isGm) || !!placing} />
              {editLayout && isGm && !maximized && (
                <div className="resize-handle" onPointerDown={(e) => startPlacement(e, w, 'resize')} title="resize" />
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
