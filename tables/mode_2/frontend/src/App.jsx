import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { IS_DEV, apiPost } from './api.js'
import { useGame } from './useGame.js'
import { Hub } from './hub.js'
import { t } from './i18n.js'
import { bindProfileSync, createProfileSync, loadUi, normalizeUi, bumpZ } from './profileStore.js'
import Toolbar from './Toolbar.jsx'
import Desktop from './Desktop.jsx'
import AssetBrowser from './AssetBrowser.jsx'
import { assetUrl } from './api.js'
import {
  placeWithPush, overlaps, compact, tidy, diffGrids, findFreeSpot, resolveLocalGrids,
  boardCols, pushDown, pixelsFromGrid, gridFromPixels, GRID_MAX_COLS, GRID_MAX_ROWS,
} from './layout.js'

const EMPTY_UI = { min: {}, max: null, grid: {}, autoLayout: false, z: {}, float: {}, v: 2 }

function Ghost({ drag }) {
  if (!drag) return null
  const g = drag.ghost || ''
  let content = <span>{g || '\u25CF'}</span>
  if (/^(data:image|https?:)/i.test(g)) content = <img src={g} alt="" />
  else if (/\.(png|jpe?g|gif|webp)$/i.test(g)) content = <img src={assetUrl(g)} alt="" />
  return (
    <div className="drag-overlay">
      <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>{content}</div>
    </div>
  )
}

export default function App() {
  const [watchPid, setWatchPid] = useState(null)
  const {
    state, stateAs, me, error, apiStatus, apiFlash, profiles, profileRev, chat,
    mutate, roll, clearRolls, setName, chatSend, loadOlder, clearChat,
  } = useGame(watchPid)
  const hubRef = useRef(null)
  if (!hubRef.current) hubRef.current = new Hub()
  const hub = hubRef.current

  const [ui, setUi] = useState(EMPTY_UI)
  const syncRef = useRef(null)
  const skipSave = useRef(true)
  const watched = watchPid && profiles ? profiles.find((p) => p.pid === watchPid) : null
  const viewMe = useMemo(() => {
    if (!me || !watchPid) return me
    return {
      isGm: false,
      spectator: true,
      realGm: !!me.isGm,
      id: watchPid,
      pid: me.pid,
      name: (watched && watched.name) || watchPid,
      actorName: me.name,
    }
  }, [me, watchPid, watched && watched.name])
  const profilePid = watchPid || (me && me.pid) || ''
  // Układ gracza (i zakładki MG nad graczem) liczy się z profilu i ze stanu tego samego widoku.
  const playerView = !!viewMe && !viewMe.isGm
  const viewReady = !!state && stateAs === (watchPid || '')
  const [profileReady, setProfileReady] = useState(false)
  const [files, setFiles] = useState(false)
  const [picker, setPicker] = useState(null)
  const [drag, setDrag] = useState(null)
  const [toasts, setToasts] = useState([])
  const [bannerMinId, setBannerMinId] = useState(null)
  const [boardW, setBoardW] = useState(0)

  const toast = useCallback((text) => {
    const id = Math.random()
    setToasts((l) => [...l, { id, text }])
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), 4500)
  }, [])

  useEffect(() => {
    if (!profilePid) return undefined
    const sync = createProfileSync(profilePid, { legacy: !watchPid })
    syncRef.current = sync
    bindProfileSync(sync)
    let alive = true
    setProfileReady(false)
    sync.listen((snap) => {
      if (!alive) return
      skipSave.current = true
      setUi(normalizeUi(snap.ui))
    })
    skipSave.current = true
    setUi(loadUi(profilePid))
    sync.pull()
      .catch((e) => toast(e.message))
      .then(() => { if (alive) setProfileReady(true) })
    // Zamknięcie karty w ciągu 1,5 s od zmiany nie może zgubić zapisu.
    const leave = () => { sync.flush(true) }
    const onVisibility = () => { if (document.visibilityState === 'hidden') leave() }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      alive = false
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', onVisibility)
      sync.flush()
      if (syncRef.current === sync) {
        syncRef.current = null
        bindProfileSync(null)
      }
    }
  }, [profilePid, watchPid, toast])

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    if (syncRef.current) syncRef.current.queue({ ui })
  }, [ui])

  useEffect(() => {
    if (syncRef.current) syncRef.current.noteRev(profileRev)
  }, [profileRev, profilePid])

  useEffect(() => {
    if (watchPid && profiles.length && !profiles.some((p) => p.pid === watchPid)) setWatchPid(null)
  }, [profiles, watchPid])

  // Usuwamy lokalne flagi i położenia widgetów, których nie ma w tym widoku (usunięte, schowane okiem, na półce).
  // Ponowne pokazanie szuka wtedy wolnego miejsca od nowa. Dopiero gdy stan i profil dotyczą tego samego widoku,
  // żeby stary stan nie wyczyścił układu świeżo wczytanego profilu.
  useEffect(() => {
    if (!state || !viewReady || !profileReady) return
    const ids = new Set(state.widgets.map((w) => w.id))
    setUi((u) => {
      const min = Object.fromEntries(Object.entries(u.min).filter(([id]) => ids.has(id)))
      const max = u.max && ids.has(u.max) ? u.max : null
      const grid = Object.fromEntries(Object.entries(u.grid).filter(([id]) => ids.has(id)))
      const z = Object.fromEntries(Object.entries(u.z || {}).filter(([id]) => ids.has(id)))
      const float = Object.fromEntries(Object.entries(u.float || {}).filter(([id]) => ids.has(id)))
      if (Object.keys(min).length === Object.keys(u.min).length && max === u.max
        && Object.keys(grid).length === Object.keys(u.grid).length
        && Object.keys(z).length === Object.keys(u.z || {}).length
        && Object.keys(float).length === Object.keys(u.float || {}).length) return u
      return { ...u, min, max, grid, z, float }
    })
  }, [state, viewReady, profileReady, ui])

  const pickAsset = useCallback((types) => new Promise((resolve) => setPicker({ types, resolve })), [])

  useEffect(() => {
    hub.setContext({
      state, me: viewMe, mutate, roll, clearRolls, toast, t, pickAsset, onDrag: setDrag,
      chat, chatSend, loadOlder, clearChat, onFocus: onFocusWidget,
    })
  }, [hub, state, viewMe, mutate, roll, clearRolls, toast, pickAsset, chat, chatSend, loadOlder, clearChat])

  useEffect(() => () => hub.destroy(), [hub])

  const onMin = (id) => setUi((u) => ({ ...u, min: { ...u.min, [id]: true }, max: u.max === id ? null : u.max }))
  const onRestore = (id) => setUi((u) => {
    const min = { ...u.min }
    delete min[id]
    return { ...u, min, z: bumpZ(u.z, id) }
  })
  const onMax = (id) => setUi((u) => ({ ...u, max: u.max === id ? null : id }))
  const onRaise = (id) => setUi((u) => ({ ...u, z: bumpZ(u.z, id) }))
  const onFocusWidget = (id) => setUi((u) => {
    const min = { ...u.min }
    delete min[id]
    return { ...u, min, z: bumpZ(u.z, id) }
  })

  const run = (ops) => mutate(ops).catch((e) => toast(e.message))
  const fitCols = boardCols(boardW)
  const onAdd = (src, manifest) => {
    const cols = fitCols || (state && state.layout ? state.layout.cols : 64)
    if (playerView) {
      const size = (manifest && manifest.size) || [8, 6]
      const taken = state.widgets
        .filter((w) => !w.shelf && !ui.float[w.id] && grids[w.id])
        .map((w) => grids[w.id])
      const grid = findFreeSpot(taken, size[0], size[1], cols)
      if (taken.some((g) => overlaps(g, grid))) { toast(t('noRoom')); return }
      run([{ op: 'add', src, grid }])
      return
    }
    run([{ op: 'add', src, maxCols: cols }])
  }
  const onUpdate = (id, set) => run([{ op: 'update', id, set }])
  const onRemove = (id) => run([{ op: 'remove', id }])
  const onShare = (id, mode) => run([{ op: 'share', id, mode }])

  // Gracz: współrzędne MG się nie liczą. Zapisany układ zostaje, reszta dostaje pierwsze wolne miejsce.
  const local = useMemo(
    () => (state && playerView && viewReady
      ? resolveLocalGrids(state.widgets.filter((w) => !w.shelf), ui.grid, fitCols || state.layout.cols)
      : null),
    [state, playerView, viewReady, ui.grid, fitCols],
  )

  // faktyczne polozenia: u MG siatka stolu, u gracza jego wlasny uklad
  const grids = useMemo(() => {
    const out = {}
    if (!state) return out
    state.widgets.forEach((w) => {
      out[w.id] = (local && local.grids[w.id]) || w.grid
    })
    return out
  }, [state, local])

  // Nowo ułożone widgety (świeżo pokazane, własne) zapisują się w profilu i zostają tam, gdzie leżą.
  useEffect(() => {
    if (!local || !viewReady || !profileReady) return
    const fresh = Object.entries(local.fresh)
    if (!fresh.length) return
    setUi((u) => {
      const grid = { ...u.grid }
      fresh.forEach(([id, g]) => { grid[id] = { grid: g, gv: 0 } })
      return { ...u, grid }
    })
  }, [local, viewReady, profileReady])

  const displayGrids = useMemo(() => {
    const minimizedIds = new Set(state ? state.widgets.filter((w) => ui.min[w.id]).map((w) => w.id) : [])
    if (!state || !ui.autoLayout || minimizedIds.size === 0) return grids
    const hidden = new Set(minimizedIds)
    Object.keys(ui.float).forEach((id) => hidden.add(id))
    const items = state.widgets.filter((w) => !w.shelf).map((w) => ({ id: w.id, grid: grids[w.id] || w.grid }))
    return compact(items, hidden, fitCols || state.layout.cols)
  }, [state, ui.autoLayout, ui.min, ui.float, grids, fitCols])

  const sendShared = (changes, cols, rows) => {
    const ops = []
    const growCols = Math.max(state.layout.cols, cols)
    const growRows = Math.max(state.layout.rows, rows)
    if (growCols !== state.layout.cols || growRows !== state.layout.rows) {
      ops.push({
        op: 'layout',
        cols: Math.min(GRID_MAX_COLS, growCols),
        rows: Math.min(GRID_MAX_ROWS, growRows),
      })
    }
    changes.forEach((c) => {
      const set = { grid: c.grid }
      if (c.shelf === false) set.shelf = false
      ops.push({ op: 'update', id: c.id, set })
    })
    if (cols !== growCols || rows !== growRows) {
      ops.push({
        op: 'layout',
        cols: Math.min(GRID_MAX_COLS, cols),
        rows: Math.min(GRID_MAX_ROWS, rows),
      })
    }
    if (ops.length) run(ops)
  }

  const onLayout = (changes, layoutSize) => {
    if (viewMe && viewMe.isGm) {
      const cols = layoutSize ? layoutSize.cols : state.layout.cols
      const rows = layoutSize ? layoutSize.rows : state.layout.rows
      sendShared(changes, cols, rows)
      return
    }
    setUi((u) => {
      const grid = { ...u.grid }
      changes.forEach((c) => { grid[c.id] = { grid: c.grid, gv: 0 } })
      return { ...u, grid }
    })
  }
  const onResetLocal = () => setUi((u) => ({ ...u, grid: {} }))

  const onTidy = () => {
    const cols = fitCols || state.layout.cols
    const hidden = new Set(state.widgets.filter((w) => ui.min[w.id]).map((w) => w.id))
    const items = state.widgets
      .filter((w) => !w.shelf && !ui.float[w.id])
      .map((w) => ({ id: w.id, grid: displayGrids[w.id] || grids[w.id] || w.grid }))
    if (!items.length) return
    const result = tidy(items, hidden, cols)
    const before = {}
    items.forEach((it) => {
      const widget = state.widgets.find((w) => w.id === it.id)
      before[it.id] = viewMe && viewMe.isGm ? widget.grid : (grids[it.id] || widget.grid)
    })
    const changes = diffGrids(before, result.grids)
    if (viewMe && viewMe.isGm) {
      sendShared(changes, cols, Math.max(1, result.rows))
      return
    }
    if (changes.length) onLayout(changes)
  }

  // polka (tylko MG): widget wraca na plansze, sasiedzi ustepuja
  const onPlaceShelf = (id) => {
    const w = state.widgets.find((x) => x.id === id)
    if (!w) return
    const cols = fitCols || state.layout.cols
    const items = state.widgets
      .filter((x) => !x.shelf && !ui.float[x.id])
      .map((x) => ({ id: x.id, grid: x.grid }))
    const spot = {
      ...w.grid,
      w: Math.min(w.grid.w, cols),
      c: Math.min(w.grid.c, Math.max(1, cols - Math.min(w.grid.w, cols) + 1)),
    }
    items.push({ id: w.id, grid: spot })
    const res = placeWithPush(items, w.id, spot, cols, state.layout.rows)
    if (!res.ok) { toast(t('noRoom')); return }
    const changes = items
      .filter((it) => it.id !== w.id && JSON.stringify(res.grids[it.id]) !== JSON.stringify(it.grid))
      .map((it) => ({ id: it.id, grid: res.grids[it.id] }))
    changes.push({ id: w.id, grid: res.grids[w.id], shelf: false })
    sendShared(changes, cols, Math.max(1, res.rows))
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

  const onFloatChange = (id, box) => setUi((u) => ({ ...u, float: { ...u.float, [id]: box } }))

  const onToggleFloat = (id) => {
    const cols = fitCols || state.layout.cols
    if (ui.float[id]) {
      const g = gridFromPixels(ui.float[id], cols)
      const items = state.widgets
        .filter((w) => !w.shelf && w.id !== id && !ui.float[w.id])
        .map((w) => ({ id: w.id, grid: (viewMe && viewMe.isGm ? w.grid : (grids[w.id] || w.grid)) }))
      items.push({ id, grid: g })
      const base = {}
      items.forEach((it) => { base[it.id] = it.grid })
      const res = placeWithPush(items, id, g, cols, Math.max(state.layout.rows, g.r + g.h - 1))
      if (!res.ok) { toast(t('noRoom')); return }
      setUi((u) => {
        const float = { ...u.float }
        delete float[id]
        return { ...u, float }
      })
      const changes = diffGrids(base, res.grids)
      if (viewMe && viewMe.isGm && !playerView) sendShared(changes, cols, Math.max(1, res.rows))
      else if (changes.length) onLayout(changes)
      return
    }
    const g = grids[id]
    if (!g) return
    setUi((u) => ({ ...u, float: { ...u.float, [id]: pixelsFromGrid(g) }, z: bumpZ(u.z, id) }))
  }

  useEffect(() => {
    if (!state || !viewMe || !viewMe.isGm || playerView || !boardW || !viewReady) return
    const cols = boardCols(boardW)
    const items = state.widgets
      .filter((w) => !w.shelf && !(w.owner && !w.share))
      .map((w) => ({ id: w.id, grid: w.grid }))
    const fitted = pushDown(items, cols)
    const before = {}
    items.forEach((it) => { before[it.id] = it.grid })
    const changes = diffGrids(before, fitted.grids)
    const rows = Math.max(1, fitted.rows)
    if (!changes.length && state.layout.cols === cols && state.layout.rows === rows) return
    sendShared(changes, cols, rows)
  }, [state, viewMe, playerView, boardW, viewReady])

  const onName = () => {
    const v = window.prompt(t('setName'), me.name)
    if (v !== null) setName(v.trim().slice(0, 40))
  }

  const minimized = useMemo(
    () => (state ? state.widgets.filter((w) => ui.min[w.id] && !w.shelf) : []),
    [state, ui.min],
  )
  const shelved = useMemo(
    () => (state && viewMe && viewMe.isGm ? state.widgets.filter((w) => w.shelf) : []),
    [state, viewMe],
  )

  if (error === 'auth') return <div className="boot">Unauthorized</div>
  if (error) return <div className="boot">Error: {error}</div>
  if (!state || !me) return <div className="boot">...</div>

  return (
    <div className={'app' + (viewReady ? '' : ' is-switching')}>
      <Toolbar
        me={viewMe}
        account={me}
        state={state}
        apiStatus={apiStatus}
        apiFlash={apiFlash}
        hasLocal={Object.keys(ui.grid).length > 0}
        onResetLocal={onResetLocal}
        autoLayout={ui.autoLayout}
        onToggleAuto={() => setUi((u) => ({ ...u, autoLayout: !u.autoLayout }))}
        onTidy={onTidy}
        onAdd={onAdd}
        onFiles={() => setFiles(true)}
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
      {me.isGm && (
        <nav className="player-tabs" aria-label={t('myTable')}>
          <button type="button" className={!watchPid ? 'primary' : ''} onClick={() => setWatchPid(null)}>{t('myTable')}</button>
          {profiles.map((p) => (
            <span className="player-tab" key={p.pid}>
              <button
                type="button"
                className={watchPid === p.pid ? 'primary' : ''}
                onClick={() => setWatchPid(p.pid)}
              >
                <i className={'tab-dot' + (p.online ? ' is-on' : '')} />
                {p.name || p.pid}
              </button>
              {!p.online && !p.gm && (
                <button
                  type="button"
                  className="tab-x"
                  title={t('removePlayer')}
                  onClick={() => {
                    const name = p.name || p.pid
                    if (!window.confirm(t('removePlayerConfirm').replace('{name}', name))) return
                    apiPost('profile-remove', { pid: p.pid })
                      .then(() => { if (watchPid === p.pid) setWatchPid(null) })
                      .catch((e) => toast(e.message))
                  }}
                >
                  {'\u00d7'}
                </button>
              )}
            </span>
          ))}
        </nav>
      )}
      <Desktop
        key={watchPid || 'self'}
        state={state}
        isGm={!!viewMe && viewMe.isGm}
        me={viewMe}
        mutate={mutate}
        pickAsset={pickAsset}
        hub={hub}
        ui={ui}
        grids={grids}
        displayGrids={displayGrids}
        autoLayout={ui.autoLayout}
        onViewWidth={setBoardW}
        onRaise={onRaise}
        onToggleFloat={onToggleFloat}
        onFloatChange={onFloatChange}
        dragTargetId={drag ? drag.targetId : null}
        interacting={!!drag}
        minimized={minimized}
        shelved={shelved}
        onMin={onMin}
        onRestore={onRestore}
        onPlaceShelf={onPlaceShelf}
        onMax={onMax}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onShare={onShare}
        onLayout={onLayout}
      />

      <Ghost drag={drag} />

      {files && <AssetBrowser mode="manage" toast={toast} onClose={() => setFiles(false)} />}
      {picker && (
        <AssetBrowser
          mode="pick"
          types={picker.types}
          toast={toast}
          canUpload={!!me.isGm}
          onPick={(path) => { picker.resolve(path); setPicker(null) }}
          onClose={() => { picker.resolve(null); setPicker(null) }}
        />
      )}

      <div className="toasts">
        {toasts.map((x) => <div key={x.id} className="toast">{x.text}</div>)}
      </div>

      {state.banner && (() => {
        const b = state.banner
        const toneClass = `tone-${b.tone || 'info'}`
        const minimizedLocal = !b.pause || bannerMinId === b.id
        if (minimizedLocal) {
          return (
            <div className={`safety-pill ${toneClass}`}>
              <button type="button" className="ghost" style={{ padding: 0, color: 'inherit', fontWeight: 600 }} onClick={() => setBannerMinId(null)}>
                {b.title || t('safetyExpand')}
              </button>
              {me.isGm && (
                <button
                  type="button"
                  className="ghost"
                  style={{ padding: '0 4px', color: 'inherit', opacity: 0.8 }}
                  title={t('safetyResumeAll')}
                  onClick={() => run([{ op: 'banner', scope: b.scope, banner: null }])}
                >
                  ✕
                </button>
              )}
            </div>
          )
        }
        return (
          <div className="safety-backdrop" role="dialog" aria-modal="true" aria-label={b.title || t('safetyPaused')}>
            <div className={`safety-card ${toneClass}`}>
              <div className="safety-badge">{t('safetyPaused')}</div>
              <h2 className="safety-title">{b.title || t('safetyPaused')}</h2>
              {b.text && <p className="safety-text">{b.text}</p>}
              <div className="safety-meta">
                {t('safetyAnonymous')}
                {b.audience === 'gm' ? ` • ${t('safetyGmOnly')}` : ''}
              </div>
              <div className="safety-actions">
                {me.isGm && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => run([{ op: 'banner', scope: b.scope, banner: null }])}
                  >
                    {t('safetyResumeAll')}
                  </button>
                )}
                <button type="button" onClick={() => setBannerMinId(b.id)}>
                  {t('safetyMinimize')}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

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
