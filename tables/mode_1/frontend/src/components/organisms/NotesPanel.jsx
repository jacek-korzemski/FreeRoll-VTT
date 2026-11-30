// @appgraff screen.panel-notes
import React, { useState, useCallback, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import NoteEditor from '../molecules/NoteEditor'
import FloatingNoteWindow from '../molecules/FloatingNoteWindow'
import { useNotesTemplate } from '../../contexts/NotesTemplateContext'
import { readNoteStorageData } from '../../utils/noteTemplateMeta'
import { t } from '../../lang'
import { getTableItem, removeTableItem, setTableItem } from '../../utils/tableStorage'

const STORAGE_KEY_CONFIG = 'vtt_notes_config'
const STORAGE_KEY_FLOATS = 'vtt_notes_floats'

const FLOAT_MIN_W = 280
const FLOAT_MIN_H = 180
const FLOAT_DEF_W = 560
const FLOAT_DEF_H = 440
const FLOAT_HEADER_H = 36
const FLOAT_BASE_Z = 900000

function normalizeConfig(raw) {
  const editorIds =
    raw?.editorIds && Array.isArray(raw.editorIds) && raw.editorIds.length > 0
      ? raw.editorIds
      : ['1']
  let primaryId =
    raw?.primaryId && editorIds.includes(raw.primaryId) ? raw.primaryId : editorIds[0]
  let secondaryId =
    raw?.secondaryId && editorIds.includes(raw.secondaryId) ? raw.secondaryId : null
  if (secondaryId === primaryId) {
    secondaryId = editorIds.find((id) => id !== primaryId) ?? null
  }
  let splitView = !!raw?.splitView && editorIds.length > 1
  const sidebarOpen = raw?.sidebarOpen !== false
  if (splitView && !secondaryId && editorIds.length >= 2) {
    secondaryId = editorIds.find((id) => id !== primaryId) ?? null
  }
  if (!secondaryId) splitView = false
  return { editorIds, primaryId, secondaryId, splitView, sidebarOpen }
}

function listLabel(noteId, sources) {
  const fromCtx = sources?.find((s) => s.noteId === noteId)?.title?.trim()
  if (fromCtx) return fromCtx
  const stored = readNoteStorageData(noteId)?.title?.trim()
  if (stored) return stored
  return t('notes.listUntitled')
}

/** Clamp a floating note window rect so it always stays fully inside the viewport. */
function clampFloatRect(rect) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(
    Math.max(rect.width ?? FLOAT_DEF_W, FLOAT_MIN_W),
    Math.max(FLOAT_MIN_W, vw)
  )
  const height = Math.min(
    Math.max(rect.height ?? FLOAT_DEF_H, FLOAT_MIN_H),
    Math.max(FLOAT_MIN_H, vh)
  )
  const minVisible = rect.collapsed ? FLOAT_HEADER_H : height
  const left = Math.min(Math.max(0, rect.left ?? 0), Math.max(0, vw - width))
  const top = Math.min(Math.max(0, rect.top ?? 0), Math.max(0, vh - minVisible))
  return { left, top, width, height }
}

function loadFloats() {
  const saved = getTableItem(STORAGE_KEY_FLOATS)
  if (!saved) return { floats: {}, maxZ: 0 }
  try {
    const parsed = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { floats: {}, maxZ: 0 }
    }
    const entries = Object.entries(parsed)
      .filter(([, f]) => f && typeof f === 'object')
      .sort((a, b) => (a[1].z || 0) - (b[1].z || 0))
    const floats = {}
    let z = 0
    for (const [fid, f] of entries) {
      z += 1
      floats[fid] = { ...clampFloatRect(f), collapsed: !!f.collapsed, z }
    }
    return { floats, maxZ: z }
  } catch {
    return { floats: {}, maxZ: 0 }
  }
}

function NotesPanel() {
  const { setNoteOrder, sources } = useNotesTemplate() || {}

  const [editorIds, setEditorIds] = useState(['1'])
  const [primaryId, setPrimaryId] = useState('1')
  const [secondaryId, setSecondaryId] = useState(null)
  const [splitView, setSplitView] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [splitAllowed, setSplitAllowed] = useState(true)
  const [expandedNoteId, setExpandedNoteId] = useState(null)
  const floatZRef = useRef(0)
  const [floats, setFloats] = useState(() => {
    const { floats: loaded, maxZ } = loadFloats()
    floatZRef.current = maxZ
    return loaded
  })

  useEffect(() => {
    setTableItem(STORAGE_KEY_FLOATS, JSON.stringify(floats))
  }, [floats])

  // Drop windows whose notepad no longer exists (deleted or stale storage).
  useEffect(() => {
    setFloats((prev) => {
      const stale = Object.keys(prev).filter((fid) => !editorIds.includes(fid))
      if (stale.length === 0) return prev
      const next = { ...prev }
      stale.forEach((fid) => delete next[fid])
      return next
    })
  }, [editorIds])

  // Re-clamp all floating windows when the browser window is resized.
  useEffect(() => {
    const onWindowResize = () => {
      setFloats((prev) => {
        let changed = false
        const next = {}
        for (const [fid, f] of Object.entries(prev)) {
          const r = clampFloatRect(f)
          next[fid] = { ...f, ...r }
          if (
            r.left !== f.left ||
            r.top !== f.top ||
            r.width !== f.width ||
            r.height !== f.height
          ) {
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
    window.addEventListener('resize', onWindowResize)
    return () => window.removeEventListener('resize', onWindowResize)
  }, [])

  const openFloat = useCallback((fid) => {
    setFloats((prev) => {
      const existing = prev[fid]
      floatZRef.current += 1
      if (existing) {
        return { ...prev, [fid]: { ...existing, collapsed: false, z: floatZRef.current } }
      }
      const offset = 80 + (Object.keys(prev).length % 6) * 28
      const base = clampFloatRect({
        left: offset,
        top: offset,
        width: FLOAT_DEF_W,
        height: FLOAT_DEF_H,
      })
      return { ...prev, [fid]: { ...base, collapsed: false, z: floatZRef.current } }
    })
  }, [])

  const closeFloat = useCallback((fid) => {
    setFloats((prev) => {
      if (!prev[fid]) return prev
      const next = { ...prev }
      delete next[fid]
      return next
    })
  }, [])

  const focusFloat = useCallback((fid) => {
    setFloats((prev) => {
      const f = prev[fid]
      if (!f) return prev
      floatZRef.current += 1
      return { ...prev, [fid]: { ...f, z: floatZRef.current } }
    })
  }, [])

  const toggleFloatCollapsed = useCallback((fid) => {
    setFloats((prev) =>
      prev[fid] ? { ...prev, [fid]: { ...prev[fid], collapsed: !prev[fid].collapsed } } : prev
    )
  }, [])

  const moveFloat = useCallback((fid, left, top) => {
    setFloats((prev) => {
      const f = prev[fid]
      if (!f) return prev
      const r = clampFloatRect({ ...f, left, top })
      return { ...prev, [fid]: { ...f, left: r.left, top: r.top } }
    })
  }, [])

  const resizeFloat = useCallback((fid, rect) => {
    setFloats((prev) => {
      const f = prev[fid]
      if (!f) return prev
      const r = clampFloatRect({ ...f, ...rect })
      return { ...prev, [fid]: { ...f, ...r } }
    })
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const apply = () => {
      const narrow = mq.matches
      setSplitAllowed(!narrow)
      if (narrow) setSplitView(false)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    if (!splitView || !splitAllowed) {
      setExpandedNoteId(null)
    }
  }, [splitView, splitAllowed])

  useEffect(() => {
    const saved = getTableItem(STORAGE_KEY_CONFIG)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        const n = normalizeConfig(parsed)
        setEditorIds(n.editorIds)
        setPrimaryId(n.primaryId)
        setSecondaryId(n.secondaryId)
        setSplitView(n.splitView)
        setSidebarOpen(n.sidebarOpen)
        const migrated = JSON.stringify({
          editorIds: n.editorIds,
          primaryId: n.primaryId,
          secondaryId: n.secondaryId,
          splitView: n.splitView,
          sidebarOpen: n.sidebarOpen,
        })
        if (migrated !== saved) {
          setTableItem(STORAGE_KEY_CONFIG, migrated)
        }
      } catch {
        // ignore
      }
    }
  }, [])

  useEffect(() => {
    setNoteOrder?.(editorIds)
  }, [editorIds, setNoteOrder])

  const persistToDisk = useCallback((next) => {
    setTableItem(STORAGE_KEY_CONFIG, JSON.stringify(next))
  }, [])

  const applyConfig = useCallback(
    (next) => {
      persistToDisk(next)
      setEditorIds(next.editorIds)
      setPrimaryId(next.primaryId)
      setSecondaryId(next.secondaryId)
      setSplitView(next.splitView)
      setSidebarOpen(next.sidebarOpen)
    },
    [persistToDisk]
  )

  const selectPrimary = useCallback(
    (id) => {
      if (!editorIds.includes(id)) return
      let sec = secondaryId
      if (sec === id) {
        sec = editorIds.find((eid) => eid !== id) ?? null
      }
      const nextSplit = splitView && splitAllowed && !!sec && sec !== id
      const narrow =
        typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
      applyConfig({
        editorIds,
        primaryId: id,
        secondaryId: nextSplit ? sec : null,
        splitView: nextSplit,
        sidebarOpen: narrow ? false : sidebarOpen,
      })
    },
    [editorIds, secondaryId, splitView, splitAllowed, sidebarOpen, applyConfig]
  )

  const assignToLeftSlot = useCallback(
    (id) => {
      if (!editorIds.includes(id)) return
      if (primaryId === id) {
        setExpandedNoteId(null)
        return
      }
      const np = id
      let ns = secondaryId
      if (ns === np) {
        ns = primaryId !== np ? primaryId : editorIds.find((x) => x !== np) ?? null
      }
      if (ns === np) {
        ns = editorIds.find((x) => x !== np) ?? null
      }
      applyConfig({
        editorIds,
        primaryId: np,
        secondaryId: ns,
        splitView: true,
        sidebarOpen,
      })
      setExpandedNoteId(null)
    },
    [editorIds, primaryId, secondaryId, sidebarOpen, applyConfig]
  )

  const assignToRightSlot = useCallback(
    (id) => {
      if (!editorIds.includes(id)) return
      if (secondaryId === id) {
        setExpandedNoteId(null)
        return
      }
      const ns = id
      let np = primaryId
      if (np === ns) {
        np = secondaryId !== ns ? secondaryId : editorIds.find((x) => x !== ns) ?? null
      }
      if (np === ns) {
        np = editorIds.find((x) => x !== ns) ?? null
      }
      applyConfig({
        editorIds,
        primaryId: np,
        secondaryId: ns,
        splitView: true,
        sidebarOpen,
      })
      setExpandedNoteId(null)
    },
    [editorIds, primaryId, secondaryId, sidebarOpen, applyConfig]
  )

  const handleNoteRowClick = useCallback(
    (id) => {
      if (splitView && splitAllowed) {
        setExpandedNoteId((prev) => (prev === id ? null : id))
        return
      }
      selectPrimary(id)
    },
    [splitView, splitAllowed, selectPrimary]
  )

  const handleAddNotepad = useCallback(() => {
    const newId = Date.now().toString()
    const newIds = [...editorIds, newId]
    let sec = secondaryId
    if (splitView && splitAllowed) {
      if (!sec || !newIds.includes(sec)) {
        sec = newIds.find((eid) => eid !== newId) ?? null
      }
    } else {
      sec = null
    }
    const nextSplit = splitView && splitAllowed && !!sec && sec !== newId
    applyConfig({
      editorIds: newIds,
      primaryId: newId,
      secondaryId: nextSplit ? sec : null,
      splitView: nextSplit,
      sidebarOpen,
    })
  }, [editorIds, secondaryId, splitView, splitAllowed, sidebarOpen, applyConfig])

  const removeNotepadInternal = useCallback(
    (id) => {
      if (editorIds.length <= 1) return
      const newIds = editorIds.filter((eid) => eid !== id)
      let np = primaryId === id ? newIds[0] : primaryId
      let ns = secondaryId
      if (secondaryId === id) {
        ns = newIds.find((i) => i !== np) ?? null
      }
      if (ns === np) ns = newIds.find((i) => i !== np) ?? null
      const nextSplit = splitView && splitAllowed && !!ns && ns !== np
      applyConfig({
        editorIds: newIds,
        primaryId: np,
        secondaryId: nextSplit ? ns : null,
        splitView: nextSplit,
        sidebarOpen,
      })
      removeTableItem(`vtt_notes_${id}`)
      setExpandedNoteId((ex) => (ex === id ? null : ex))
    },
    [editorIds, primaryId, secondaryId, splitView, splitAllowed, sidebarOpen, applyConfig]
  )

  const handleRemoveFromSidebar = useCallback(
    (e, id) => {
      e.stopPropagation()
      if (editorIds.length <= 1) return
      if (!confirm(t('notes.removeConfirm'))) return
      removeNotepadInternal(id)
    },
    [editorIds, removeNotepadInternal]
  )

  const handleRemoveFromEditor = useCallback(
    (id) => {
      removeNotepadInternal(id)
    },
    [removeNotepadInternal]
  )

  const handleSplitToggle = useCallback(
    (enabled) => {
      if (!splitAllowed && enabled) return
      setExpandedNoteId(null)
      if (!enabled) {
        applyConfig({
          editorIds,
          primaryId,
          secondaryId: null,
          splitView: false,
          sidebarOpen,
        })
        return
      }
      const other = editorIds.find((i) => i !== primaryId) ?? null
      applyConfig({
        editorIds,
        primaryId,
        secondaryId: other,
        splitView: !!other,
        sidebarOpen,
      })
    },
    [splitAllowed, editorIds, primaryId, sidebarOpen, applyConfig]
  )

  const toggleSidebar = useCallback(() => {
    applyConfig({
      editorIds,
      primaryId,
      secondaryId,
      splitView,
      sidebarOpen: !sidebarOpen,
    })
  }, [applyConfig, editorIds, primaryId, secondaryId, splitView, sidebarOpen])

  const visibleIds =
    splitView && splitAllowed && secondaryId && secondaryId !== primaryId
      ? [primaryId, secondaryId]
      : [primaryId]

  return (
    <div className="notes-panel">
      <div className={`notes-sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        {!sidebarOpen ? (
          <button
            type="button"
            className="notes-sidebar-toggle"
            onClick={toggleSidebar}
            title={t('pdf.expandSidebar')}
          >
            ▶
          </button>
        ) : (
          <>
            <div className="notes-sidebar-header">
              <span className="notes-sidebar-title">📝 {t('notes.title')}</span>
              <button
                type="button"
                className="notes-sidebar-toggle open"
                onClick={toggleSidebar}
                title={t('pdf.collapseSidebar')}
              >
                ◀
              </button>
            </div>
            <div className="notes-sidebar-list">
              {editorIds.map((id) => {
                const showPicker = splitView && splitAllowed && expandedNoteId === id
                const isSingleActive = !splitView && primaryId === id
                const isLeft = splitView && splitAllowed && primaryId === id
                const isRight = splitView && splitAllowed && secondaryId === id
                return (
                  <div key={id} className="notes-item-wrap">
                    <button
                      type="button"
                      className={`notes-item${isSingleActive ? ' active' : ''}${
                        isLeft ? ' is-left-slot' : ''
                      }${isRight ? ' is-right-slot' : ''}${showPicker ? ' is-slot-picker-parent' : ''}`}
                      onClick={() => handleNoteRowClick(id)}
                      title={listLabel(id, sources)}
                    >
                      <span className="notes-item-icon">📋</span>
                      <span className="notes-item-name">{listLabel(id, sources)}</span>
                      {splitView && splitAllowed && (
                        <span className="notes-item-slot-badges" aria-hidden="true">
                          {isLeft && (
                            <span className="notes-slot-badge notes-slot-badge--left">L</span>
                          )}
                          {isRight && (
                            <span className="notes-slot-badge notes-slot-badge--right">R</span>
                          )}
                        </span>
                      )}
                      <span
                        className={`notes-item-popout${floats[id] ? ' open' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          openFloat(id)
                        }}
                        title={t('notes.popout')}
                        role="presentation"
                      >
                        ⧉
                      </span>
                      {editorIds.length > 1 && (
                        <span
                          className="notes-item-remove"
                          onClick={(e) => handleRemoveFromSidebar(e, id)}
                          title={t('notes.remove')}
                          role="presentation"
                        >
                          ✕
                        </span>
                      )}
                    </button>
                    {showPicker && (
                      <div className="notes-item-slot-picker">
                        <button
                          type="button"
                          className="notes-slot-btn notes-slot-btn--left"
                          onClick={(e) => {
                            e.stopPropagation()
                            assignToLeftSlot(id)
                          }}
                        >
                          {t('notes.slotLeft')}
                        </button>
                        <button
                          type="button"
                          className="notes-slot-btn notes-slot-btn--right"
                          onClick={(e) => {
                            e.stopPropagation()
                            assignToRightSlot(id)
                          }}
                        >
                          {t('notes.slotRight')}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              className="notes-add-btn notes-sidebar-add"
              onClick={handleAddNotepad}
            >
              + {t('notes.addEditor')}
            </button>

            {splitAllowed && editorIds.length >= 2 && (
              <div className="notes-sidebar-split">
                <div className="notes-sidebar-split-label">{t('notes.viewMode')}</div>
                <div className="notes-sidebar-split-toggle">
                  <button
                    type="button"
                    className={!splitView ? 'active' : ''}
                    onClick={() => handleSplitToggle(false)}
                  >
                    {t('notes.viewSingle')}
                  </button>
                  <button
                    type="button"
                    className={splitView ? 'active' : ''}
                    onClick={() => handleSplitToggle(true)}
                  >
                    {t('notes.viewSplit')}
                  </button>
                </div>
                {splitView && (
                  <p className="notes-split-pick-hint">{t('notes.splitPickHint')}</p>
                )}
              </div>
            )}
            {!splitAllowed && editorIds.length >= 2 && (
              <p className="notes-split-narrow-hint">{t('notes.splitNarrowHint')}</p>
            )}
          </>
        )}
      </div>

      <div className="notes-main-area">
        <div
          className={
            visibleIds.length > 1 ? 'notes-editors-split' : 'notes-editors-single'
          }
        >
          {visibleIds.map((id) => (
            <NoteEditor
              key={id}
              id={id}
              noteIndex={editorIds.indexOf(id) + 1}
              onRemove={handleRemoveFromEditor}
              canRemove={editorIds.length > 1}
            />
          ))}
        </div>
      </div>

      {createPortal(
        <>
          {Object.entries(floats).map(([fid, f]) => (
            <FloatingNoteWindow
              key={fid}
              id={fid}
              title={listLabel(fid, sources)}
              noteIndex={editorIds.indexOf(fid) + 1}
              left={f.left}
              top={f.top}
              width={f.width}
              height={f.height}
              collapsed={f.collapsed}
              zIndex={FLOAT_BASE_Z + f.z}
              canRemove={editorIds.length > 1}
              onRemove={handleRemoveFromEditor}
              onFocus={() => focusFloat(fid)}
              onMove={(l, tp) => moveFloat(fid, l, tp)}
              onResize={(r) => resizeFloat(fid, r)}
              onToggleCollapsed={() => toggleFloatCollapsed(fid)}
              onClose={() => closeFloat(fid)}
            />
          ))}
        </>,
        document.body
      )}
    </div>
  )
}

export default NotesPanel
