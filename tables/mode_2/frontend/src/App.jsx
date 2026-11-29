import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { IS_DEV } from './api.js'
import { useGame } from './useGame.js'
import { Hub } from './hub.js'
import { t } from './i18n.js'
import Toolbar from './Toolbar.jsx'
import Desktop from './Desktop.jsx'
import AssetBrowser from './AssetBrowser.jsx'
import { assetUrl } from './api.js'
import { placeWithPush, inBounds } from './layout.js'

const UI_KEY = 'vtt2_ui'

function loadUi() {
  try {
    const raw = JSON.parse(localStorage.getItem(UI_KEY) || '{}')
    return { min: raw.min || {}, max: raw.max || null, grid: raw.grid || {} }
  } catch (e) {
    return { min: {}, max: null, grid: {} }
  }
}

function Ghost({ drag }) {
  if (!drag) return null
  const g = drag.ghost || ''
  let content = <span>{g || '\u25CF'}</span>
  if (/^(data:image|https?:)/i.test(g)) content = <img src={g} alt="" />
  else if (/\.(png|jpe?g|gif|webp)$/i.test(g) && !/\s/.test(g)) content = <img src={assetUrl(g)} alt="" />
  return (
    <div className="drag-overlay">
      <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>{content}</div>
    </div>
  )
}

export default function App() {
  const { state, me, error, apiStatus, apiFlash, mutate, roll, setName } = useGame()
  const hubRef = useRef(null)
  if (!hubRef.current) hubRef.current = new Hub()
  const hub = hubRef.current

  const [ui, setUi] = useState(loadUi)
  const [files, setFiles] = useState(false)
  const [picker, setPicker] = useState(null)
  const [drag, setDrag] = useState(null)
  const [toasts, setToasts] = useState([])

  const toast = useCallback((text) => {
    const id = Math.random()
    setToasts((l) => [...l, { id, text }])
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), 4500)
  }, [])

  useEffect(() => { localStorage.setItem(UI_KEY, JSON.stringify(ui)) }, [ui])

  // usuwamy lokalne flagi widgetow, ktorych juz nie ma
  useEffect(() => {
    if (!state) return
    const ids = new Set(state.widgets.map((w) => w.id))
    setUi((u) => {
      const min = Object.fromEntries(Object.entries(u.min).filter(([id]) => ids.has(id)))
      const max = u.max && ids.has(u.max) ? u.max : null
      // lokalne polozenia przepadaja, gdy MG zmienil widget (gv) albo go usunal
      const gv = Object.fromEntries(state.widgets.map((w) => [w.id, w.gv || 0]))
      const grid = Object.fromEntries(Object.entries(u.grid).filter(([id, o]) => ids.has(id) && o.gv === gv[id]))
      if (Object.keys(min).length === Object.keys(u.min).length && max === u.max && Object.keys(grid).length === Object.keys(u.grid).length) return u
      return { min, max, grid }
    })
  }, [state])

  const pickAsset = useCallback((types) => {
    if (!me || !me.isGm) {
      toast(t('onlyGm'))
      return Promise.resolve(null)
    }
    return new Promise((resolve) => setPicker({ types, resolve }))
  }, [me, toast])

  useEffect(() => {
    hub.setContext({ state, me, mutate, roll, toast, t, pickAsset, onDrag: setDrag })
  }, [hub, state, me, mutate, roll, toast, pickAsset])

  useEffect(() => () => hub.destroy(), [hub])

  const onMin = (id) => setUi((u) => ({ ...u, min: { ...u.min, [id]: true }, max: u.max === id ? null : u.max }))
  const onRestore = (id) => setUi((u) => { const min = { ...u.min }; delete min[id]; return { ...u, min } })
  const onMax = (id) => setUi((u) => ({ ...u, max: u.max === id ? null : id }))

  const run = (ops) => mutate(ops).catch((e) => toast(e.message))
  const onAdd = (src) => run([{ op: 'add', src }])
  const onUpdate = (id, set) => run([{ op: 'update', id, set }])
  const onRemove = (id) => run([{ op: 'remove', id }])

  // faktyczne polozenia: u gracza lokalne nadpisania (dopoki MG nie zmienil widgetu)
  const grids = useMemo(() => {
    const out = {}
    if (!state) return out
    state.widgets.forEach((w) => {
      const o = me && !me.isGm ? ui.grid[w.id] : null
      const ok = o && o.gv === (w.gv || 0) && inBounds(o.grid, state.layout.cols, state.layout.rows)
      out[w.id] = ok ? o.grid : w.grid
    })
    return out
  }, [state, me, ui.grid])

  const onLayout = (changes) => {
    if (me.isGm) {
      run(changes.map((c) => ({ op: 'update', id: c.id, set: { grid: c.grid } })))
      return
    }
    const gvOf = Object.fromEntries(state.widgets.map((w) => [w.id, w.gv || 0]))
    setUi((u) => {
      const grid = { ...u.grid }
      changes.forEach((c) => { grid[c.id] = { grid: c.grid, gv: gvOf[c.id] } })
      return { ...u, grid }
    })
  }
  const onResetLocal = () => setUi((u) => ({ ...u, grid: {} }))

  // polka (tylko MG): widget wraca na plansze w zapamietane miejsce, sasiedzi ustepuja
  const onPlaceShelf = (id) => {
    const w = state.widgets.find((x) => x.id === id)
    if (!w) return
    const items = state.widgets.filter((x) => !x.shelf).map((x) => ({ id: x.id, grid: x.grid }))
    items.push({ id: w.id, grid: w.grid })
    const res = placeWithPush(items, w.id, w.grid, state.layout.cols, state.layout.rows)
    if (!res.ok) { toast(t('noRoom')); return }
    const ops = [{ op: 'update', id: w.id, set: { shelf: false } }]
    items.forEach((it) => {
      if (it.id !== w.id && JSON.stringify(res.grids[it.id]) !== JSON.stringify(it.grid)) {
        ops.push({ op: 'update', id: it.id, set: { grid: res.grids[it.id] } })
      }
    })
    run(ops)
  }

  const onPresetApply = (id) => run([{ op: 'preset-apply', id }])
  const onPresetNew = () => {
    const name = window.prompt(t('presetName'), '')
    if (name !== null) run([{ op: 'preset-save', name: name.trim() }])
  }
  const onPresetUpdate = (id) => run([{ op: 'preset-save', id }])
  const onPresetRename = (id, current) => {
    const name = window.prompt(t('presetRename'), current)
    if (name && name.trim()) run([{ op: 'preset-rename', id, name: name.trim() }])
  }
  const onPresetDelete = (id) => {
    if (window.confirm(t('presetDeleteConfirm'))) run([{ op: 'preset-delete', id }])
  }

  const onGrid = () => {
    const v = window.prompt(t('gridSize'), `${state.layout.cols}x${state.layout.rows}`)
    const m = v && v.match(/^\s*(\d+)\s*[xX*,\s]\s*(\d+)\s*$/)
    if (m) run([{ op: 'layout', cols: Number(m[1]), rows: Number(m[2]) }])
  }
  const onName = () => {
    const v = window.prompt(t('setName'), me.name)
    if (v !== null) setName(v.trim().slice(0, 40))
  }

  const minimized = useMemo(
    () => (state ? state.widgets.filter((w) => ui.min[w.id] && !w.shelf) : []),
    [state, ui.min],
  )
  const shelved = useMemo(
    () => (state && me && me.isGm ? state.widgets.filter((w) => w.shelf) : []),
    [state, me],
  )

  if (error === 'auth') return <div className="boot">Unauthorized</div>
  if (error) return <div className="boot">Error: {error}</div>
  if (!state || !me) return <div className="boot">...</div>

  return (
    <div className="app">
      <Toolbar
        me={me}
        state={state}
        apiStatus={apiStatus}
        apiFlash={apiFlash}
        hasLocal={Object.keys(ui.grid).length > 0}
        onResetLocal={onResetLocal}
        onAdd={onAdd}
        onFiles={() => setFiles(true)}
        onGrid={onGrid}
        onName={onName}
        presetActions={{
          apply: onPresetApply,
          create: onPresetNew,
          update: onPresetUpdate,
          rename: onPresetRename,
          remove: onPresetDelete,
        }}
        toast={toast}
      />
      <Desktop
        state={state}
        isGm={me.isGm}
        hub={hub}
        ui={ui}
        grids={grids}
        dragTargetId={drag ? drag.targetId : null}
        interacting={!!drag}
        onMin={onMin}
        onMax={onMax}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onLayout={onLayout}
      />
      {(minimized.length > 0 || shelved.length > 0) && (
        <footer className="dock">
          {minimized.map((w) => (
            <button type="button" key={w.id} className="pill" onClick={() => onRestore(w.id)} title={t('restore')}>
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

      <Ghost drag={drag} />

      {files && <AssetBrowser mode="manage" toast={toast} onClose={() => setFiles(false)} />}
      {picker && (
        <AssetBrowser
          mode="pick"
          types={picker.types}
          toast={toast}
          onPick={(path) => { picker.resolve(path); setPicker(null) }}
          onClose={() => { picker.resolve(null); setPicker(null) }}
        />
      )}

      <div className="toasts">
        {toasts.map((x) => <div key={x.id} className="toast">{x.text}</div>)}
      </div>

      {IS_DEV && (
        <button
          type="button"
          className="dev-switch"
          onClick={() => {
            localStorage.setItem('vtt2_dev_role', me.isGm ? 'player' : 'gm')
            location.reload()
          }}
        >
          DEV: {me.isGm ? 'GM' : 'Player'} (switch)
        </button>
      )}
    </div>
  )
}
