import React, { useRef, useEffect, useState, useCallback, lazy, Suspense, useId } from 'react'
import SimpleWYSIWYG from '../atoms/SimpleWYSIWYG'
import { t } from '../../lang'
import { API_BASE, ENABLE_L5R } from '../../../config'
import { extractBodyContent } from '../../utils/noteTemplateMeta'
import { mountTemplate } from '../../utils/templateRuntime'
import { useNotesTemplate } from '../../contexts/NotesTemplateContext'
import { useAnchoredMenuPosition } from '../../hooks/useAnchoredMenuPosition'
import { getTableItem, removeTableItem, setTableItem } from '../../utils/tableStorage'

// Build-time literal: when EnableL5r is off, the dynamic imports guarded by this
// constant are unreachable and the L5R importer / compendium code is dropped from the bundle.
const L5R_BUILD = import.meta.env.VITE_ENABLE_L5R === 'true'
const L5R_TEMPLATE_ID = 'l5r_5e.html'
const CompendiumPicker = L5R_BUILD ? lazy(() => import('./CompendiumPicker')) : null

// Maps a picked compendium entry onto the `<target>_<suffix>` fields of a sheet row.
const PICKER_FIELD_MAP = {
  weapon: (e) => ({
    name: e.name,
    range: e.range,
    damage: e.damage,
    qualities: [e.qualities, e.grips].filter(Boolean).join(' · '),
  }),
  armor: (e) => ({ name: e.name, resistance: e.resistance, qualities: e.qualities }),
  technique: (e) => ({
    name: e.name,
    type: e.type,
    rank: e.rank,
    ring: e.ring,
    activation: e.activation,
    effects: e.effects,
    opportunities: e.opportunities,
  }),
}

// All field suffixes of a single technique slot, used when clearing / shifting rows.
const TECH_FIELD_SUFFIXES = ['name', 'type', 'rank', 'ring', 'activation', 'effects', 'opportunities']

function extractTitle(html) {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i)
  return titleMatch ? titleMatch[1] : ''
}

function NoteEditor({ id, noteIndex = 1, onRemove, canRemove, registerNoteTemplate: registerProp, unregisterNoteTemplate: unregisterProp }) {
  const ctx = useNotesTemplate() || {}
  const registerNoteTemplate = registerProp ?? ctx.registerNoteTemplate
  const unregisterNoteTemplate = unregisterProp ?? ctx.unregisterNoteTemplate
  const refreshNoteSources = ctx.refreshNoteSources
  const subscribeNoteChange = ctx.subscribeNoteChange
  const emitNoteChange = ctx.emitNoteChange
  const instanceId = useId()
  const storageKey = `vtt_notes_${id}`
  const editorRef = useRef(null)
  const rootRef = useRef(null)
  const suppressPersistRef = useRef(false)
  const pendingRemoteRef = useRef(null)
  const templateRef = useRef(null)
  const menuRef = useRef(null)
  const loadMenuRef = useRef(null)
  const saveMenuRef = useRef(null)
  const saveDropdownRef = useRef(null)
  const fieldsRef = useRef({})
  const handleFieldChangeRef = useRef(null)
  const mountHandleRef = useRef(null)
  const [initialContent, setInitialContent] = useState('')
  const [title, setTitle] = useState('')
  const [mode, setMode] = useState('notepad')
  const [templateHtml, setTemplateHtml] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [templateFields, setTemplateFields] = useState({})
  const [showLoadMenu, setShowLoadMenu] = useState(false)
  const [showSaveMenu, setShowSaveMenu] = useState(false)
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [showMismatchModal, setShowMismatchModal] = useState(false)
  const [pendingJsonFields, setPendingJsonFields] = useState(null)
  const [mismatchInfo, setMismatchInfo] = useState({ source: '', current: '' })
  const [templates, setTemplates] = useState([])
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templatesError, setTemplatesError] = useState(false)
  const [templateRenderKey, setTemplateRenderKey] = useState(0)
  const [pickerState, setPickerState] = useState(null)
  const [techClearState, setTechClearState] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null)

  useEffect(() => {
    const saved = getTableItem(storageKey)
    if (saved) {
      try {
        const data = JSON.parse(saved)
        if (data.mode === 'template' && data.templateHtml) {
          setMode('template')
          setTemplateHtml(data.templateHtml)
          setTemplateId(data.templateId || '')
          setTemplateFields(data.fields || {})
          fieldsRef.current = data.fields || {}
          setTitle(data.title || '')
        } else {
          setMode('notepad')
          setInitialContent(data.content || '')
          setTitle(data.title || '')
        }
      } catch {
        setInitialContent(saved)
      }
    } else {
      setInitialContent('Notatnik')
    }
  }, [storageKey])

  // Persists note data and notifies other mounted editors of the same note
  // (e.g. a floating window) so they can mirror the change live.
  const persist = useCallback((data) => {
    if (suppressPersistRef.current) return
    setTableItem(storageKey, JSON.stringify(data))
    emitNoteChange?.(id, { origin: instanceId, data })
    refreshNoteSources?.()
  }, [storageKey, id, instanceId, emitNoteChange, refreshNoteSources])

  const stateRef = useRef({ mode, templateHtml, title })
  stateRef.current = { mode, templateHtml, title }

  // --- Notepad mode persistence ---
  const saveNotepad = useCallback((content, newTitle) => {
    const data = {
      mode: 'notepad',
      content: content ?? editorRef.current?.getContent() ?? '',
      title: newTitle ?? title,
      lastModified: Date.now()
    }
    persist(data)
  }, [title, persist])

  const handleChange = useCallback((content) => {
    saveNotepad(content, title)
  }, [saveNotepad, title])

  // --- Template mode persistence ---
  const saveTemplate = useCallback((fields, newTitle) => {
    const data = {
      mode: 'template',
      templateHtml,
      templateId,
      fields: fields ?? templateFields,
      title: newTitle ?? title,
      lastModified: Date.now()
    }
    persist(data)
  }, [templateHtml, templateId, templateFields, title, persist])

  const handleFieldChange = useCallback((fieldName, value) => {
    fieldsRef.current = { ...fieldsRef.current, [fieldName]: value }
    setTemplateFields(fieldsRef.current)
    const data = {
      mode: 'template',
      templateHtml,
      templateId,
      fields: fieldsRef.current,
      title,
      lastModified: Date.now()
    }
    persist(data)
  }, [templateHtml, templateId, title, persist])

  handleFieldChangeRef.current = handleFieldChange

  // --- Live sync with other mounted editors of this note ---
  // (e.g. the same notepad open in the bottom panel and in a floating window).
  const applyRemoteNow = useCallback((msg) => {
    suppressPersistRef.current = true
    try {
      if (msg.cleared) {
        editorRef.current?.clear()
        setMode('notepad')
        setTemplateHtml('')
        setTemplateId('')
        fieldsRef.current = {}
        setTemplateFields({})
        setTitle('')
        setInitialContent('Notatnik')
        return
      }
      const data = msg.data
      if (!data || typeof data !== 'object') return
      const current = stateRef.current
      if (typeof data.title === 'string' && data.title !== current.title) {
        setTitle(data.title)
      }
      if (data.mode === 'template' && data.templateHtml) {
        if (current.mode !== 'template' || data.templateHtml !== current.templateHtml) {
          fieldsRef.current = data.fields || {}
          setTemplateFields(fieldsRef.current)
          setMode('template')
          setTemplateHtml(data.templateHtml)
          setTemplateId(data.templateId || '')
        } else {
          const fields = data.fields || {}
          fieldsRef.current = fields
          setTemplateFields(fields)
          const handle = mountHandleRef.current
          if (handle) {
            for (const [name, value] of Object.entries(fields)) {
              if (handle.getFieldValue(name) !== value) handle.setFieldValue(name, value)
            }
          }
        }
      } else if (data.mode === 'notepad') {
        const content = data.content ?? ''
        if (current.mode !== 'notepad') setMode('notepad')
        const el = editorRef.current?.getElement()
        if (el && el.innerHTML !== content) el.innerHTML = content
        setInitialContent(content)
      }
    } finally {
      suppressPersistRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!subscribeNoteChange) return undefined
    return subscribeNoteChange(id, (msg) => {
      if (msg.origin === instanceId) return
      const root = rootRef.current
      if (root && document.activeElement && root.contains(document.activeElement)) {
        // Local user is editing here: apply on blur so we don't yank the caret.
        pendingRemoteRef.current = true
        return
      }
      applyRemoteNow(msg)
    })
  }, [id, instanceId, subscribeNoteChange, applyRemoteNow])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const onFocusOut = (e) => {
      if (e.relatedTarget && root.contains(e.relatedTarget)) return
      if (!pendingRemoteRef.current) return
      pendingRemoteRef.current = false
      // Apply the freshest persisted state, not the stale captured message —
      // local edits since then may have already won.
      const raw = getTableItem(storageKey)
      let msg = { cleared: true }
      if (raw != null) {
        let data = null
        try { data = JSON.parse(raw) } catch { /* legacy raw string */ }
        msg = data && typeof data === 'object' ? { data } : { data: { mode: 'notepad', content: raw } }
      }
      applyRemoteNow(msg)
    }
    root.addEventListener('focusout', onFocusOut)
    return () => root.removeEventListener('focusout', onFocusOut)
  }, [id, storageKey, applyRemoteNow])

  const handleTitleChange = useCallback((e) => {
    const newTitle = e.target.value
    setTitle(newTitle)
    if (mode === 'notepad') {
      saveNotepad(undefined, newTitle)
    } else {
      saveTemplate(undefined, newTitle)
    }
  }, [mode, saveNotepad, saveTemplate])

  // --- Template rendering (runs only when template HTML or mode changes) ---
  useEffect(() => {
    if (mode !== 'template' || !templateRef.current || !templateHtml) return

    const container = templateRef.current
    const handle = mountTemplate({
      container,
      html: templateHtml,
      scopeId: `note-${id}`,
      fields: fieldsRef.current,
      onFieldChange: (name, value) => handleFieldChangeRef.current?.(name, value),
    })
    mountHandleRef.current = handle

    const fieldEntries = handle.getFieldElements()
      .map(el => {
        const name = el.getAttribute('data-field')
        if (!name) return null
        let label = name
        let prev = el.previousElementSibling
        while (prev && prev.tagName === 'BR') prev = prev.previousElementSibling
        if (prev && prev.tagName === 'STRONG') {
          label = prev.textContent.replace(/:\s*$/, '').trim() || name
        } else {
          const next = el.nextElementSibling
          if (next && next.tagName === 'STRONG') {
            label = next.textContent.replace(/:\s*$/, '').trim() || name
          }
        }
        return { name, label }
      })
      .filter(Boolean)
    const fieldNames = [...new Set(fieldEntries.map(e => e.name))]
    const fieldLabels = Object.fromEntries(fieldEntries.map(e => [e.name, e.label]))
    if (registerNoteTemplate) {
      registerNoteTemplate(id, instanceId, { noteIndex, title, fieldNames, fieldLabels, getFieldValue: handle.getFieldValue })
    }

    // L5R card pickers: only wired in builds with EnableL5r.
    const pickerCleanups = []
    if (ENABLE_L5R) {
      container.querySelectorAll('[data-l5r-picker]').forEach((btn) => {
        const onClick = (e) => {
          e.preventDefault()
          const category = btn.getAttribute('data-l5r-picker')
          if (!category) return
          // Fixed slot (e.g. weapon1) or auto first-free slot (e.g. tech1..tech6).
          const target = btn.getAttribute('data-l5r-target')
          const targetPrefix = btn.getAttribute('data-l5r-target-prefix')
          const targetCount = parseInt(btn.getAttribute('data-l5r-target-count') || '0', 10)
          if (targetPrefix && targetCount > 0) {
            setPickerState({ category, targetPrefix, targetCount })
          } else if (target) {
            setPickerState({ category, target })
          }
        }
        btn.addEventListener('click', onClick)
        pickerCleanups.push(() => btn.removeEventListener('click', onClick))
      })

      // Clear / shift-up buttons (e.g. per technique slot).
      container.querySelectorAll('[data-l5r-clear-prefix]').forEach((btn) => {
        const onClick = (e) => {
          e.preventDefault()
          const prefix = btn.getAttribute('data-l5r-clear-prefix')
          const index = parseInt(btn.getAttribute('data-l5r-clear-index') || '0', 10)
          const count = parseInt(btn.getAttribute('data-l5r-clear-count') || '0', 10)
          if (!prefix || index < 1 || count < 1) return
          const name = String(mountHandleRef.current?.getFieldValue(`${prefix}${index}_name`) || '').trim()
          setTechClearState({ prefix, index, count, name })
        }
        btn.addEventListener('click', onClick)
        pickerCleanups.push(() => btn.removeEventListener('click', onClick))
      })
    }

    return () => {
      if (unregisterNoteTemplate) unregisterNoteTemplate(id, instanceId)
      pickerCleanups.forEach((fn) => fn())
      handle.unmount()
      mountHandleRef.current = null
    }
  }, [mode, templateHtml, templateRenderKey, id, instanceId, noteIndex, title, registerNoteTemplate, unregisterNoteTemplate])

  const applyPicker = useCallback((entry) => {
    const handle = mountHandleRef.current
    if (handle && pickerState) {
      const builder = PICKER_FIELD_MAP[pickerState.category]
      if (builder) {
        // Auto mode: drop the entry into the first slot whose name field is empty
        // (e.g. tech1..tech6); fall back to the last slot when all are filled.
        let target = pickerState.target
        if (!target && pickerState.targetPrefix && pickerState.targetCount > 0) {
          const { targetPrefix, targetCount } = pickerState
          target = `${targetPrefix}${targetCount}`
          for (let i = 1; i <= targetCount; i++) {
            const slot = `${targetPrefix}${i}`
            if (!String(handle.getFieldValue(`${slot}_name`) || '').trim()) {
              target = slot
              break
            }
          }
        }
        if (target) {
          const values = builder(entry)
          for (const [suffix, value] of Object.entries(values)) {
            handle.setFieldValue(`${target}_${suffix}`, value ?? '')
          }
        }
      }
    }
    setPickerState(null)
  }, [pickerState])

  const handleTechClearConfirm = useCallback(() => {
    const handle = mountHandleRef.current
    if (handle && techClearState) {
      const { prefix, index, count } = techClearState
      // Shift every following slot up one row, then blank out the last slot.
      for (let i = index; i < count; i++) {
        for (const s of TECH_FIELD_SUFFIXES) {
          handle.setFieldValue(`${prefix}${i}_${s}`, handle.getFieldValue(`${prefix}${i + 1}_${s}`) ?? '')
        }
      }
      for (const s of TECH_FIELD_SUFFIXES) {
        handle.setFieldValue(`${prefix}${count}_${s}`, '')
      }
    }
    setTechClearState(null)
  }, [techClearState])

  const handleTechClearCancel = useCallback(() => setTechClearState(null), [])

  // --- Export ---
  const handleExportHtml = useCallback(() => {
    setShowSaveMenu(false)
    const filename = title || `notepad-${id}`

    let bodyHtml = ''
    let extraStyles = ''
    let extraScripts = ''
    if (mode === 'notepad') {
      bodyHtml = editorRef.current?.getContent() || ''
    } else {
      const handle = mountHandleRef.current
      if (!handle) return
      const serialized = handle.serialize()
      bodyHtml = serialized.bodyHtml
      extraStyles = serialized.stylesHtml
      extraScripts = serialized.scriptsHtml
    }

    const blob = new Blob([`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${filename}</title>
  <style>
    body { font-family: sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; line-height: 1.6; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    td { border: 1px solid #ccc; padding: 8px; }
    .section-header { text-align: center; font-weight: bold; background: #f5f5f5; }
    .section-header-sm { text-align: center; font-weight: bold; color: #666; }
    .center { text-align: center; }
    .right { text-align: right; }
    input[type="text"], textarea { border: 1px solid #ccc; padding: 2px 4px; border-radius: 3px; font-family: inherit; }
    input.plain, textarea.plain { border: none; border-bottom: 1px solid #ccc; border-radius: 0; }
    input.circle { width: 36px; height: 36px; border-radius: 50%; text-align: center; font-weight: bold; border: 2px solid #999; }
    input.box { text-align: center; }
    input.xs { width: 36px; } input.sm { width: 60px; } .wide { width: 100%; box-sizing: border-box; }
    .roll-btn { display: none; }
  </style>
${extraStyles}
</head>
<body>
${bodyHtml}
${extraScripts}
</body>
</html>`], { type: 'text/html' })

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename.replace(/[^a-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/gi, '-')}.html`
    a.click()
    URL.revokeObjectURL(url)
  }, [title, id, mode])

  const handleExportJson = useCallback(() => {
    setShowSaveMenu(false)
    if (mode !== 'template') return
    const filename = title || `template-${id}`
    const data = {
      mode: 'template',
      templateId,
      templateHtml,
      fields: templateFields,
      title,
      lastModified: Date.now()
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename.replace(/[^a-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/gi, '-')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [mode, templateId, templateHtml, templateFields, title, id])

  // --- Import ---
  useEffect(() => {
    if (!showLoadMenu) return
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setShowLoadMenu(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showLoadMenu])

  useEffect(() => {
    if (!showSaveMenu) return
    const handleClickOutside = (e) => {
      if (saveMenuRef.current && !saveMenuRef.current.contains(e.target)) setShowSaveMenu(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showSaveMenu])

  useAnchoredMenuPosition(menuRef, loadMenuRef, showLoadMenu, [mode, ENABLE_L5R])
  useAnchoredMenuPosition(saveMenuRef, saveDropdownRef, showSaveMenu && mode === 'template', [mode])

  const handleImportLocal = useCallback(() => {
    setShowLoadMenu(false)
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.html,.htm,.txt,.json'
    input.onchange = (e) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (event) => {
        const raw = event.target?.result || ''

        if (file.name.endsWith('.json')) {
          try {
            const data = JSON.parse(raw)
            if (data.mode === 'template' && data.templateHtml) {
              setMode('template')
              setTemplateHtml(data.templateHtml)
              setTemplateId(data.templateId || '')
              fieldsRef.current = data.fields || {}
              setTemplateFields(fieldsRef.current)
              setTitle(data.title || '')
              persist(data)
              return
            }
          } catch { /* not valid json, treat as HTML */ }
        }

        const content = extractBodyContent(raw)
        const hasFields = /<[^>]+data-field=/.test(content)

        if (hasFields) {
          const detectedTitle = extractTitle(raw) || file.name.replace(/\.[^.]+$/, '')
          setMode('template')
          setTemplateHtml(raw)
          setTemplateId('')
          fieldsRef.current = {}
          setTemplateFields({})
          setTitle(detectedTitle)
          const data = {
            mode: 'template',
            templateHtml: raw,
            templateId: '',
            fields: {},
            title: detectedTitle,
            lastModified: Date.now()
          }
          persist(data)
        } else {
          setMode('notepad')
          const detectedTitle = extractTitle(raw) || ''
          if (detectedTitle) setTitle(detectedTitle)
          setInitialContent(content)
          editorRef.current?.setContent(content)
          saveNotepad(content, detectedTitle || title)
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }, [title, saveNotepad, persist])

  const applyJsonFields = useCallback((fields) => {
    fieldsRef.current = { ...fieldsRef.current, ...fields }
    setTemplateFields(fieldsRef.current)
    const data = {
      mode: 'template',
      templateHtml,
      templateId,
      fields: fieldsRef.current,
      title,
      lastModified: Date.now()
    }
    persist(data)
    setTemplateRenderKey(k => k + 1)
  }, [templateHtml, templateId, title, persist])

  const handleImportJson = useCallback(() => {
    setShowLoadMenu(false)
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = (e) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (event) => {
        try {
          const data = JSON.parse(event.target?.result || '')
          if (!data.fields || typeof data.fields !== 'object') return

          const sourceId = data.templateId || data.title || ''
          const currentId = templateId || title || ''
          const isCompatible = !sourceId || !currentId || sourceId === currentId

          if (isCompatible) {
            applyJsonFields(data.fields)
          } else {
            setPendingJsonFields(data.fields)
            setMismatchInfo({
              source: data.title || data.templateId || '?',
              current: title || templateId || '?'
            })
            setShowMismatchModal(true)
          }
        } catch { /* invalid json */ }
      }
      reader.readAsText(file)
    }
    input.click()
  }, [templateId, title, applyJsonFields])

  const handleImportL5R = useCallback(() => {
    setShowLoadMenu(false)
    if (!L5R_BUILD) return
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.csv,.tsv,.tab,.txt'
    input.onchange = (e) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = async (event) => {
        const text = String(event.target?.result || '')
        let fields
        try {
          const mod = await import('../../utils/l5rImport')
          fields = mod.parseL5RCharacterSheet(text).fields
        } catch {
          return
        }
        if (!fields || Object.keys(fields).length === 0) return
        const newTitle = fields.character_name || file.name.replace(/\.[^.]+$/, '')

        // Already on the L5R template: just merge fields and refresh the title.
        if (templateId === L5R_TEMPLATE_ID) {
          applyJsonFields(fields)
          setTitle(newTitle)
          saveTemplate({ ...fieldsRef.current }, newTitle)
          return
        }

        // Otherwise load the L5R template first, then apply the parsed fields.
        try {
          const res = await fetch(`${API_BASE}?action=get-template&id=${encodeURIComponent(L5R_TEMPLATE_ID)}`)
          const html = await res.text()
          fieldsRef.current = { ...fields }
          setMode('template')
          setTemplateHtml(html)
          setTemplateId(L5R_TEMPLATE_ID)
          setTemplateFields(fieldsRef.current)
          setTitle(newTitle)
          const data = {
            mode: 'template',
            templateHtml: html,
            templateId: L5R_TEMPLATE_ID,
            fields: fieldsRef.current,
            title: newTitle,
            lastModified: Date.now(),
          }
          persist(data)
          setTemplateRenderKey(k => k + 1)
        } catch {
          // silently fail
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }, [templateId, applyJsonFields, saveTemplate, persist])

  const handleMismatchConfirm = useCallback(() => {
    if (pendingJsonFields) {
      applyJsonFields(pendingJsonFields)
    }
    setShowMismatchModal(false)
    setPendingJsonFields(null)
  }, [pendingJsonFields, applyJsonFields])

  const handleMismatchCancel = useCallback(() => {
    setShowMismatchModal(false)
    setPendingJsonFields(null)
  }, [])

  const handleImportTemplate = useCallback(async () => {
    setShowLoadMenu(false)
    setShowTemplateModal(true)
    setTemplatesLoading(true)
    setTemplatesError(false)
    try {
      const res = await fetch(`${API_BASE}?action=list-templates`)
      const data = await res.json()
      if (data.success) {
        setTemplates(data.templates)
      } else {
        setTemplatesError(true)
      }
    } catch {
      setTemplatesError(true)
    } finally {
      setTemplatesLoading(false)
    }
  }, [])

  const handleSelectTemplate = useCallback(async (template) => {
    try {
      const res = await fetch(`${API_BASE}?action=get-template&id=${encodeURIComponent(template.id)}`)
      const html = await res.text()

      const detectedTitle = extractTitle(html) || template.name
      setMode('template')
      setTemplateHtml(html)
      setTemplateId(template.id)
      fieldsRef.current = {}
      setTemplateFields({})
      setTitle(detectedTitle)

      const data = {
        mode: 'template',
        templateHtml: html,
        templateId: template.id,
        fields: {},
        title: detectedTitle,
        lastModified: Date.now()
      }
      persist(data)
    } catch {
      // silently fail
    }
    setShowTemplateModal(false)
  }, [persist])

  const executeClearNotepad = useCallback(() => {
    if (mode === 'notepad') {
      editorRef.current?.clear()
    }
    setMode('notepad')
    setTemplateHtml('')
    setTemplateId('')
    fieldsRef.current = {}
    setTemplateFields({})
    setTitle('')
    setInitialContent('Notatnik')
    removeTableItem(storageKey)
    emitNoteChange?.(id, { origin: instanceId, cleared: true })
    refreshNoteSources?.()
  }, [storageKey, mode, id, instanceId, emitNoteChange, refreshNoteSources])

  const executeRemoveNotepad = useCallback(() => {
    removeTableItem(storageKey)
    emitNoteChange?.(id, { origin: instanceId, removed: true })
    onRemove(id)
  }, [storageKey, onRemove, id, instanceId, emitNoteChange])

  const handleClear = useCallback(() => {
    setConfirmAction('clear')
  }, [])

  const handleRemove = useCallback(() => {
    setConfirmAction('remove')
  }, [])

  const handleConfirmAction = useCallback(() => {
    if (confirmAction === 'clear') executeClearNotepad()
    else if (confirmAction === 'remove') executeRemoveNotepad()
    setConfirmAction(null)
  }, [confirmAction, executeClearNotepad, executeRemoveNotepad])

  const handleConfirmCancel = useCallback(() => setConfirmAction(null), [])

  return (
    <div className="note-editor" ref={rootRef}>
      <div className="note-editor-header">
        <input
          type="text"
          className="note-editor-title"
          value={title}
          onChange={handleTitleChange}
          placeholder={t('notes.titlePlaceholder')}
          maxLength={50}
        />
        <span className={`note-mode-badge ${mode}`}>
          {mode === 'template' ? t('notes.modeTemplate') : t('notes.modeNotepad')}
        </span>
        <div className="note-editor-actions">
          <div className="note-load-wrapper" ref={menuRef}>
            <button onClick={() => setShowLoadMenu(v => !v)} title={t('notes.import')}>
              📂
            </button>
            {showLoadMenu && (
              <div className="note-load-menu" ref={loadMenuRef}>
                <button onClick={handleImportLocal}>{t('notes.importLocal')}</button>
                <button onClick={handleImportTemplate}>{t('notes.importTemplate')}</button>
                {ENABLE_L5R && (<>
                  <hr className="note-load-menu-separator" />
                  <button onClick={handleImportL5R}>{t('l5r.importCsv')}</button>
                </>)}
                {mode === 'template' && (<>
                  <hr className="note-load-menu-separator" />
                  <button onClick={handleImportJson}>{t('notes.importJson')}</button>
                </>)}
              </div>
            )}
          </div>
          <div className="note-save-wrapper" ref={saveMenuRef}>
            <button onClick={() => {
              if (mode === 'notepad') {
                handleExportHtml()
              } else {
                setShowSaveMenu(v => !v)
              }
            }} title={t('notes.export')}>
              💾
            </button>
            {showSaveMenu && mode === 'template' && (
              <div className="note-load-menu" ref={saveDropdownRef}>
                <button onClick={handleExportJson}>{t('notes.saveJson')}</button>
                <button onClick={handleExportHtml}>{t('notes.saveHtml')}</button>
              </div>
            )}
          </div>
          <button onClick={handleClear} title={t('notes.clear')} className="note-btn-danger">
            🧽
          </button>
          {canRemove && (
            <button onClick={handleRemove} title={t('notes.remove')} className="note-btn-close">
              🗑️
            </button>
          )}
        </div>
      </div>

      <div className="note-editor-content">
        {mode === 'notepad' && initialContent && (
          <SimpleWYSIWYG
            ref={editorRef}
            height="100%"
            placeholder={t('notes.placeholder')}
            initialContent={initialContent}
            onChange={handleChange}
          />
        )}
        {mode === 'template' && (
          <div className="note-template-renderer" ref={templateRef} />
        )}
      </div>

      {showTemplateModal && (
        <div className="note-template-modal">
          <div className="note-template-modal-content">
            <h3>{t('notes.templateModalTitle')}</h3>
            <div className="note-template-list">
              {templatesLoading && <div className="note-template-loading">{t('notes.templateLoading')}</div>}
              {templatesError && <div className="note-template-error">{t('notes.templateLoadError')}</div>}
              {!templatesLoading && !templatesError && templates.length === 0 && (
                <div className="note-template-empty">{t('notes.templateEmpty')}</div>
              )}
              {templates.map(tmpl => (
                <button
                  key={tmpl.id}
                  className="note-template-item"
                  onClick={() => handleSelectTemplate(tmpl)}
                >
                  {tmpl.name}
                </button>
              ))}
            </div>
            <div className="note-template-modal-footer">
              <button onClick={() => setShowTemplateModal(false)} className="note-template-cancel">
                {t('notes.templateCancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {ENABLE_L5R && CompendiumPicker && pickerState && (
        <Suspense fallback={null}>
          <CompendiumPicker
            category={pickerState.category}
            onSelect={applyPicker}
            onClose={() => setPickerState(null)}
          />
        </Suspense>
      )}

      {showMismatchModal && (
        <div className="note-template-modal">
          <div className="note-template-modal-content">
            <h3>{t('notes.jsonMismatchTitle')}</h3>
            <p className="note-mismatch-message">
              {t('notes.jsonMismatchMessage', {
                source: mismatchInfo.source,
                current: mismatchInfo.current
              })}
            </p>
            <div className="note-template-modal-footer">
              <button onClick={handleMismatchCancel} className="note-template-cancel">
                {t('notes.jsonMismatchCancel')}
              </button>
              <button onClick={handleMismatchConfirm} className="note-mismatch-confirm">
                {t('notes.jsonMismatchConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {ENABLE_L5R && techClearState && (
        <div className="note-template-modal">
          <div className="note-template-modal-content">
            <h3>{t('l5r.clearTechTitle')}</h3>
            <p className="note-mismatch-message">
              {t('l5r.clearTechConfirm', { index: techClearState.index, name: techClearState.name || '—' })}
            </p>
            <div className="note-template-modal-footer">
              <button onClick={handleTechClearCancel} className="note-template-cancel">
                {t('l5r.cancel')}
              </button>
              <button onClick={handleTechClearConfirm} className="note-mismatch-confirm">
                {t('l5r.clearTechOk')}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="note-template-modal">
          <div className="note-template-modal-content">
            <h3>
              {confirmAction === 'clear' ? t('notes.clearConfirmTitle') : t('notes.removeConfirmTitle')}
            </h3>
            <p className="note-mismatch-message">
              {confirmAction === 'clear' ? t('notes.clearConfirm') : t('notes.removeConfirm')}
            </p>
            <div className="note-template-modal-footer">
              <button onClick={handleConfirmCancel} className="note-template-cancel">
                {t('notes.templateCancel')}
              </button>
              <button onClick={handleConfirmAction} className="note-mismatch-confirm">
                {confirmAction === 'clear' ? t('notes.clearConfirmOk') : t('notes.removeConfirmOk')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default NoteEditor
