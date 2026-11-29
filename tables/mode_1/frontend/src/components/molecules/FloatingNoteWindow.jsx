import React, { useRef } from 'react'
import { t } from '../../lang'
import NoteEditor from './NoteEditor'

const MIN_WIDTH = 280
const MIN_HEIGHT = 180

/**
 * Floating, draggable, collapsible, resizable window hosting a NoteEditor.
 * The component is "dumb": position/size live in the parent (NotesPanel),
 * which also clamps everything to the viewport.
 */
function FloatingNoteWindow({
  id,
  title,
  noteIndex,
  left,
  top,
  width,
  height,
  collapsed,
  zIndex,
  canRemove,
  onRemove,
  onFocus,
  onMove,
  onResize,
  onToggleCollapsed,
  onClose,
}) {
  const dragRef = useRef(null)
  const resizeRef = useRef(null)

  const handleDragStart = (e) => {
    if (e.button !== 0) return
    if (e.target.closest('button')) return
    dragRef.current = { x: e.clientX, y: e.clientY, left, top }
    e.currentTarget.setPointerCapture(e.pointerId)
    onFocus()
    e.preventDefault()
  }

  const handleDragMove = (e) => {
    if (!dragRef.current) return
    onMove(
      dragRef.current.left + (e.clientX - dragRef.current.x),
      dragRef.current.top + (e.clientY - dragRef.current.y)
    )
  }

  const handleDragEnd = () => {
    dragRef.current = null
  }

  const handleResizeStart = (dir) => (e) => {
    if (e.button !== 0) return
    resizeRef.current = { dir, x: e.clientX, y: e.clientY, left, top, width, height }
    e.currentTarget.setPointerCapture(e.pointerId)
    onFocus()
    e.preventDefault()
    e.stopPropagation()
  }

  const handleResizeMove = (e) => {
    const r = resizeRef.current
    if (!r) return
    const dx = e.clientX - r.x
    const dy = e.clientY - r.y
    let l = r.left
    let t2 = r.top
    let w = r.width
    let h = r.height
    if (r.dir.includes('e')) w = Math.max(MIN_WIDTH, r.width + dx)
    if (r.dir.includes('s')) h = Math.max(MIN_HEIGHT, r.height + dy)
    if (r.dir.includes('w')) {
      w = Math.max(MIN_WIDTH, r.width - dx)
      l = r.left + (r.width - w)
    }
    if (r.dir.includes('n')) {
      h = Math.max(MIN_HEIGHT, r.height - dy)
      t2 = r.top + (r.height - h)
    }
    onResize({ left: l, top: t2, width: w, height: h })
  }

  const handleResizeEnd = () => {
    resizeRef.current = null
  }

  const dirs = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

  return (
    <div
      className={`note-float${collapsed ? ' collapsed' : ''}`}
      style={{ left, top, width, height: collapsed ? 'auto' : height, zIndex }}
      onMouseDown={onFocus}
    >
      <div
        className="note-float-header"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <span className="note-float-icon">📋</span>
        <span className="note-float-title">{title}</span>
        <button
          type="button"
          className="note-float-btn"
          onClick={onToggleCollapsed}
          title={collapsed ? t('notes.floatExpand') : t('notes.floatCollapse')}
        >
          {collapsed ? '▸' : '▾'}
        </button>
        <button
          type="button"
          className="note-float-btn"
          onClick={onClose}
          title={t('notes.close')}
        >
          ✕
        </button>
      </div>
      <div className="note-float-body">
        <NoteEditor
          id={id}
          noteIndex={noteIndex}
          onRemove={onRemove}
          canRemove={canRemove}
        />
      </div>
      {!collapsed &&
        dirs.map((dir) => (
          <div
            key={dir}
            className={`note-float-resize note-float-resize--${dir}`}
            onPointerDown={handleResizeStart(dir)}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeEnd}
            onPointerCancel={handleResizeEnd}
          />
        ))}
    </div>
  )
}

export default FloatingNoteWindow
