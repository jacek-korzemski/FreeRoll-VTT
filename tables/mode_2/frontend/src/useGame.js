import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost } from './api.js'

const POLL_MS = 2000

/** Zastosowanie operacji lokalnie, zanim odpowie serwer (tylko data/update/emit). */
function optimistic(state, ops) {
  let widgets = state.widgets
  ops.forEach((op) => {
    if (op.op === 'data') {
      widgets = widgets.map((w) => {
        if (w.id !== op.id) return w
        const data = { ...(w.data || {}) }
        ;(op.unset || []).forEach((k) => delete data[k])
        Object.entries(op.set || {}).forEach(([k, v]) => { data[k] = v })
        return { ...w, data }
      })
    } else if (op.op === 'update') {
      widgets = widgets.map((w) => (w.id === op.id ? { ...w, ...op.set } : w))
    }
  })
  return widgets === state.widgets ? state : { ...state, widgets }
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
        setMe({ isGm: !!auth.isGameMaster, name: localStorage.getItem('vtt2_name') || auth.name || '' })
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
        if (res.changed) applyServer(res.state)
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

  const setName = useCallback((name) => {
    localStorage.setItem('vtt2_name', name)
    setMe((m) => (m ? { ...m, name } : m))
  }, [])

  return { state, me, error, apiStatus, apiFlash, mutate, roll, refetch, setName }
}
