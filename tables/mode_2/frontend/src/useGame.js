import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost, setAssetKey } from './api.js'

const POLL_MS = 2000

/** Zastosowanie operacji lokalnie, zanim odpowie serwer. */
function optimistic(state, ops) {
  let widgets = state.widgets
  let layout = state.layout
  let banner = state.banner
  ops.forEach((op) => {
    if (op.op === 'data') {
      widgets = widgets.map((w) => {
        if (w.id !== op.id) return w
        const data = { ...(w.data || {}) }
        ;(op.unset || []).forEach((k) => {
          if (k.startsWith('priv:*')) {
            const suffix = k.slice(6)
            Object.keys(data).forEach((dk) => {
              if (dk.startsWith('priv:') && (!suffix || dk.endsWith(suffix))) delete data[dk]
            })
          } else {
            delete data[k]
          }
        })
        Object.entries(op.set || {}).forEach(([k, v]) => { data[k] = v })
        Object.entries(op.push || {}).forEach(([k, spec]) => {
          const val = spec && typeof spec === 'object' && 'value' in spec ? spec.value : spec
          const limit = spec && typeof spec === 'object' && spec.limit ? Math.max(1, Math.min(500, spec.limit)) : 200
          const arr = Array.isArray(data[k]) ? data[k].slice() : []
          arr.push(val)
          data[k] = arr.length > limit ? arr.slice(-limit) : arr
        })
        return { ...w, data }
      })
    } else if (op.op === 'update') {
      widgets = widgets.map((w) => (w.id === op.id ? { ...w, ...op.set } : w))
    } else if (op.op === 'remove') {
      widgets = widgets.filter((w) => w.id !== op.id)
      if (banner && banner.scope === op.id) banner = null
    } else if (op.op === 'layout') {
      layout = { cols: op.cols, rows: op.rows }
    } else if (op.op === 'banner') {
      banner = op.banner ? { ...op.banner, id: 'opt', ts: Math.floor(Date.now() / 1000), scope: op.scope } : null
    }
  })
  if (widgets === state.widgets && layout === state.layout && banner === state.banner) return state
  return { ...state, widgets, layout, banner }
}

export function useGame() {
  const [state, setState] = useState(null)
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')
  const [apiStatus, setApiStatus] = useState('ok')
  const [apiFlash, setApiFlash] = useState(0)
  const ref = useRef({ version: 0, pending: 0, chain: Promise.resolve(), latest: null })

  const applyServer = useCallback((s) => {
    const r = ref.current
    if (r.pending > 0) {
      if (!r.latest || s.version >= r.latest.version) r.latest = s
      return
    }
    if (s.version === r.version && r.version !== 0) return
    r.version = s.version
    setState(s)
  }, [])

  const refetch = useCallback(async () => {
    const res = await apiGet('state')
    const r = ref.current
    r.version = res.state.version
    r.latest = null
    setState(res.state)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const auth = await apiGet('auth')
        if (!alive) return
        if (!auth.authenticated) { setError('auth'); return }
        setAssetKey(auth.assetKey || '')
        const savedName = localStorage.getItem('vtt2_name')
        const effectiveName = savedName !== null && savedName !== '' ? savedName : (auth.name || '')
        setMe({ isGm: !!auth.isGameMaster, name: effectiveName, id: auth.cid || '' })
        if (savedName && savedName !== auth.name) {
          apiPost('set-name', { name: savedName }).catch(() => {})
        }
        await refetch()
      } catch (e) {
        if (alive) setError(e.message)
      }
    })()
    return () => { alive = false }
  }, [refetch])

  useEffect(() => {
    if (!state) return undefined
    const tick = async () => {
      const r = ref.current
      if (r.pending > 0) return
      try {
        const res = await apiGet('check', { version: r.version })
        setApiStatus('ok')
        setApiFlash((n) => n + 1)
        if (res.changed) {
          applyServer(res.state)
        } else if (res.players) {
          setState((s) => {
            if (!s) return s
            if (JSON.stringify(s.players || []) === JSON.stringify(res.players)) return s
            return { ...s, players: res.players }
          })
        }
      } catch (e) {
        /* chwilowy brak sieci, nastepny tick sprobuje ponownie */
        setApiStatus('error')
        setApiFlash((n) => n + 1)
      }
    }
    const id = setInterval(tick, POLL_MS)
    return () => clearInterval(id)
  }, [!!state, applyServer])

  /** Wysyla paczke operacji (atomowo). Zapisy sa serializowane, wiec stan nie "skacze". */
  const mutate = useCallback((ops, { silent = false } = {}) => {
    const r = ref.current
    r.pending++
    setState((s) => (s ? optimistic(s, ops) : s))
    const run = r.chain.then(() => apiPost('patch', { ops }))
    r.chain = run.catch(() => {})
    return run.then(
      (res) => {
        r.latest = res.state
        r.pending--
        if (r.pending === 0) {
          const latest = r.latest
          r.latest = null
          r.version = latest.version
          setState(latest)
        }
        return res
      },
      async (err) => {
        r.pending--
        if (r.pending === 0) {
          r.latest = null
          try { await refetch() } catch (e) { /* ignore */ }
        }
        if (!silent) setError('')
        if (err && err.status === undefined) setApiStatus('error')
        throw err
      },
    )
  }, [refetch])

  const roll = useCallback(async (body) => {
    const res = await apiPost('roll', { name: (me && me.name) || '', ...body })
    applyServer(res.state)
    return res.roll
  }, [applyServer, me])

  const clearRolls = useCallback(async () => {
    const res = await apiPost('roll-clear', {})
    applyServer(res.state)
    return res
  }, [applyServer])

  const setName = useCallback((name) => {
    localStorage.setItem('vtt2_name', name)
    setMe((m) => (m ? { ...m, name } : m))
    apiPost('set-name', { name }).then((res) => {
      if (res && res.players) {
        setState((s) => (s ? { ...s, players: res.players } : s))
      }
    }).catch(() => {})
  }, [])

  return { state, me, error, apiStatus, apiFlash, mutate, roll, clearRolls, refetch, setName }
}
