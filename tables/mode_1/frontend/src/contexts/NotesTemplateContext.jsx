// @appgraff screen.panel-notes, screen.panel-macros
import React, { createContext, useContext, useState, useRef, useCallback, useMemo } from 'react'
import {
  readNoteStorageData,
  getTemplateFieldMetaFromHtml,
  getStoredTemplateFieldValue,
} from '../utils/noteTemplateMeta'

const NotesTemplateContext = createContext(null)

export function useNotesTemplate() {
  const ctx = useContext(NotesTemplateContext)
  return ctx
}

export function NotesTemplateProvider({ children }) {
  const [noteOrder, setNoteOrderState] = useState([])
  const [sourcesRevision, setSourcesRevision] = useState(0)
  const liveGettersRef = useRef({})
  /** Mounted template editors: latest title / field meta (DOM-derived). */
  const liveMetaRef = useRef({})
  /** Per-note sync bus: noteId -> Set<callback>. Lets several mounted
   *  editors of the same note (panel + floating window) mirror changes. */
  const noteListenersRef = useRef({})

  const setNoteOrder = useCallback((ids) => {
    setNoteOrderState(Array.isArray(ids) ? [...ids] : [])
  }, [])

  const refreshNoteSources = useCallback(() => {
    setSourcesRevision((r) => r + 1)
  }, [])

  const subscribeNoteChange = useCallback((noteId, cb) => {
    if (typeof cb !== 'function') return () => {}
    let set = noteListenersRef.current[noteId]
    if (!set) {
      set = new Set()
      noteListenersRef.current[noteId] = set
    }
    set.add(cb)
    return () => {
      set.delete(cb)
      if (set.size === 0) delete noteListenersRef.current[noteId]
    }
  }, [])

  const emitNoteChange = useCallback((noteId, msg) => {
    const set = noteListenersRef.current[noteId]
    if (!set) return
    set.forEach((cb) => {
      try {
        cb(msg)
      } catch (err) {
        console.error(`[notes:${noteId}] change listener failed`, err)
      }
    })
  }, [])

  const registerNoteTemplate = useCallback((noteId, instanceId, { title, fieldNames, fieldLabels, getFieldValue }) => {
    const key = instanceId ?? 'default'
    if (!liveGettersRef.current[noteId]) liveGettersRef.current[noteId] = new Map()
    if (!liveMetaRef.current[noteId]) liveMetaRef.current[noteId] = new Map()
    liveGettersRef.current[noteId].set(key, getFieldValue)
    liveMetaRef.current[noteId].set(key, {
      title: title ?? '',
      fieldNames: fieldNames || [],
      fieldLabels: fieldLabels || {},
    })
    setSourcesRevision((r) => r + 1)
  }, [])

  const unregisterNoteTemplate = useCallback((noteId, instanceId) => {
    const key = instanceId ?? 'default'
    const getters = liveGettersRef.current[noteId]
    if (getters) {
      getters.delete(key)
      if (getters.size === 0) delete liveGettersRef.current[noteId]
    }
    const metas = liveMetaRef.current[noteId]
    if (metas) {
      metas.delete(key)
      if (metas.size === 0) delete liveMetaRef.current[noteId]
    }
    setSourcesRevision((r) => r + 1)
  }, [])

  const getFieldValue = useCallback((noteId, fieldName) => {
    const getters = liveGettersRef.current[noteId]
    if (getters && getters.size > 0) {
      // Most recently registered live instance wins.
      const live = [...getters.values()][getters.size - 1]
      const v = live(fieldName)
      return v ?? ''
    }
    const data = readNoteStorageData(noteId)
    return getStoredTemplateFieldValue(data, fieldName)
  }, [])

  const sources = useMemo(() => {
    void sourcesRevision
    return noteOrder.map((id, idx) => {
      const noteIndex = idx + 1
      const stored = readNoteStorageData(id)
      const metas = liveMetaRef.current[id]
      const liveM = metas && metas.size > 0 ? [...metas.values()][metas.size - 1] : null
      const titleFromStorage = stored?.title ?? ''
      const templateMeta =
        stored?.mode === 'template' && stored?.templateHtml
          ? getTemplateFieldMetaFromHtml(stored.templateHtml)
          : { fieldNames: [], fieldLabels: {} }

      const title = liveM?.title ?? titleFromStorage
      const fieldNames =
        liveM?.fieldNames && liveM.fieldNames.length > 0 ? liveM.fieldNames : templateMeta.fieldNames
      const fieldLabels =
        liveM?.fieldLabels && Object.keys(liveM.fieldLabels).length > 0
          ? liveM.fieldLabels
          : templateMeta.fieldLabels

      return {
        noteId: id,
        noteIndex,
        title,
        fieldNames,
        fieldLabels,
      }
    })
  }, [noteOrder, sourcesRevision])

  const value = {
    sources,
    getFieldValue,
    registerNoteTemplate,
    unregisterNoteTemplate,
    setNoteOrder,
    refreshNoteSources,
    subscribeNoteChange,
    emitNoteChange,
  }

  return (
    <NotesTemplateContext.Provider value={value}>
      {children}
    </NotesTemplateContext.Provider>
  )
}
