import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost, setAssetKey } from './api.js'
import { rememberName } from './profileStore.js'

const POLL_MS = 2000
const EMPTY_CHAT = { seq: 0, epoch: 0, messages: [], more: false }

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
    } else if (op.op === 'share') {
      widgets = widgets.map((w) => (w.id === op.id ? { ...w, share: op.mode || '' } : w))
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

/**
 * Scala przyrost czatu. `seq` to kursor "wszystko do tego numeru już pobrano".
 * Numery mają dziury (cudze szepty są niewidoczne), więc o luce decyduje tylko serwer (`delta.gap`).
 * `own` (własna wiadomość po wysłaniu) trafia do listy, ale nie przesuwa kursora:
 * wiadomości innych, które wpadły wcześniej, dociągnie następny `check`.
 */
function mergeChat(prev, delta, own) {
  if (!delta) return prev
  const epoch = Number(delta.epoch || prev.epoch || 0)
  const incoming = Array.isArray(delta.messages) ? delta.messages : []
  const epochChanged = prev.epoch && epoch && epoch !== prev.epoch
  if (delta.reset || (epochChanged && !own)) {
    return {
      seq: Number(delta.seq || 0),
      epoch: epoch || prev.epoch,
      messages: incoming.slice(),
      more: !!delta.more,
    }
  }
  if (epochChanged && own) return prev
  if (delta.gap) {
    return { seq: Number(delta.seq || prev.seq), epoch: epoch || prev.epoch, messages: incoming.slice(), more: true }
  }
  const known = new Set(prev.messages.map((m) => m.seq))
  const add = incoming.filter((m) => m && !known.has(m.seq))
  let messages = prev.messages.concat(add)
  if (add.length && messages.some((m, i) => i > 0 && m.seq < messages[i - 1].seq)) {
    messages.sort((a, b) => a.seq - b.seq)
  }
  let more = prev.more
  if (messages.length > 400) {
    messages = messages.slice(-400)
    more = true
  }
  return {
    seq: own ? prev.seq : Number(delta.seq || prev.seq),
    epoch: epoch || prev.epoch,
    messages,
    more,
  }
}

export function useGame(asPid) {
  const [state, setState] = useState(null)
  const [stateAs, setStateAs] = useState('')
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')
  const [apiStatus, setApiStatus] = useState('ok')
  const [apiFlash, setApiFlash] = useState(0)
  const [profiles, setProfiles] = useState([])
  const [profileRev, setProfileRev] = useState(0)
  const [chat, setChat] = useState(EMPTY_CHAT)
  const ref = useRef({ version: 0, pending: 0, chain: Promise.resolve(), latest: null })
  const asRef = useRef(asPid || '')
  asRef.current = asPid || ''
  const chatRef = useRef(EMPTY_CHAT)
  const profileRevRef = useRef(null)
  const wantChatRef = useRef(false)
  wantChatRef.current = !!state && state.widgets.some((w) => !w.shelf && !w.owner && w.manifest && w.manifest.chat)
  const viewGen = useRef(0)
  const booted = useRef(false)

  const withAs = useCallback((params = {}) => {
    const as = asRef.current
    return as ? { ...params, as } : params
  }, [])

  const commitChat = useCallback((next) => {
    chatRef.current = next
    setChat(next)
  }, [])

  const applyChat = useCallback((delta, own) => {
    commitChat(mergeChat(chatRef.current, delta, own))
  }, [commitChat])

  const takeExtras = useCallback((res) => {
    if (res.profile && res.profile.rev !== profileRevRef.current) {
      profileRevRef.current = res.profile.rev
      setProfileRev(res.profile.rev)
    }
    if (res.profiles) {
      setProfiles((prev) => (JSON.stringify(prev) === JSON.stringify(res.profiles) ? prev : res.profiles))
    }
    if (res.chat) applyChat(res.chat, false)
  }, [applyChat])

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
    const gen = viewGen.current
    const as = asRef.current
    const res = await apiGet('state', withAs())
    if (gen !== viewGen.current) return
    const r = ref.current
    r.version = res.state.version
    r.latest = null
    setState(res.state)
    setStateAs(as)
  }, [withAs])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const auth = await apiGet('auth')
        if (!alive) return
        if (!auth.authenticated) { setError('auth'); return }
        setAssetKey(auth.assetKey || '')
        const name = auth.name || ''
        if (name) rememberName(name)
        setMe({
          isGm: !!auth.isGameMaster,
          name,
          id: auth.pid || auth.cid || '',
          pid: auth.pid || '',
        })
        booted.current = true
        await refetch()
      } catch (e) {
        if (alive) setError(e.message)
      }
    })()
    return () => { alive = false }
  }, [refetch])

  useEffect(() => {
    viewGen.current += 1
    const blank = { seq: 0, epoch: 0, messages: [], more: false }
    chatRef.current = blank
    setChat(blank)
    profileRevRef.current = null
    setProfileRev(0)
    if (!booted.current) return undefined
    refetch().catch(() => {})
    return undefined
  }, [asPid, refetch])

  useEffect(() => {
    if (!state) return undefined
    const tick = async () => {
      const r = ref.current
      if (r.pending > 0) return
      const gen = viewGen.current
      const cursor = chatRef.current
      try {
        const params = { version: r.version }
        // Bez widgetu czatu na planszy nie pobieramy dziennika w ogóle.
        if (wantChatRef.current) {
          params.chat = cursor.seq || 0
          params.chatEpoch = cursor.epoch || 0
        }
        const res = await apiGet('check', withAs(params))
        if (gen !== viewGen.current) return
        setApiStatus('ok')
        setApiFlash((n) => n + 1)
        takeExtras(res)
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
        if (gen !== viewGen.current) return
        setApiStatus('error')
        setApiFlash((n) => n + 1)
      }
    }
    const id = setInterval(tick, POLL_MS)
    tick()
    return () => clearInterval(id)
  }, [!!state, asPid, applyServer, takeExtras, withAs])

  /** Wysyla paczke operacji (atomowo). Zapisy sa serializowane, wiec stan nie "skacze". */
  const mutate = useCallback((ops, { silent = false } = {}) => {
    const r = ref.current
    const gen = viewGen.current
    r.pending++
    setState((s) => (s ? optimistic(s, ops) : s))
    const run = r.chain.then(() => apiPost('patch', { ops }, withAs()))
    r.chain = run.catch(() => {})
    return run.then(
      (res) => {
        r.latest = res.state
        r.pending--
        if (r.pending === 0 && gen === viewGen.current) {
          const latest = r.latest
          r.latest = null
          r.version = latest.version
          setState(latest)
        } else if (r.pending === 0) {
          r.latest = null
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
  }, [refetch, withAs])

  const roll = useCallback(async (body) => {
    const gen = viewGen.current
    const res = await apiPost('roll', { name: (me && me.name) || '', ...body }, withAs())
    if (gen === viewGen.current) applyServer(res.state)
    return res.roll
  }, [applyServer, me, withAs])

  const clearRolls = useCallback(async () => {
    const gen = viewGen.current
    const res = await apiPost('roll-clear', {}, withAs())
    if (gen === viewGen.current) applyServer(res.state)
    return res
  }, [applyServer, withAs])

  const chatSend = useCallback(async ({ text, to, toName }) => {
    const res = await apiPost('chat-send', {
      text,
      to: to || '',
      toName: toName || '',
    }, withAs())
    applyChat({ seq: res.seq, epoch: res.epoch, messages: res.message ? [res.message] : [] }, true)
    return res.message
  }, [applyChat, withAs])

  const loadOlder = useCallback(async () => {
    const oldest = chatRef.current.messages[0]
    if (!oldest) return []
    const res = await apiGet('chat-since', withAs({ before: String(oldest.seq), limit: '50' }))
    if (res.epoch && chatRef.current.epoch && res.epoch !== chatRef.current.epoch) {
      applyChat({ reset: true, seq: res.seq, epoch: res.epoch, messages: res.messages || [], more: res.more }, false)
      return res.messages || []
    }
    const known = new Set(chatRef.current.messages.map((m) => m.seq))
    const older = (res.messages || []).filter((m) => m && !known.has(m.seq))
    commitChat({
      ...chatRef.current,
      messages: older.concat(chatRef.current.messages),
      more: !!res.more,
    })
    return res.messages || []
  }, [applyChat, commitChat, withAs])

  const clearChat = useCallback(async () => {
    const res = await apiPost('chat-clear', {}, withAs())
    commitChat({ seq: res.seq || 0, epoch: res.epoch || 0, messages: [], more: false })
  }, [commitChat, withAs])

  const setName = useCallback((name) => {
    const clean = String(name || '').trim().slice(0, 40)
    if (clean) localStorage.setItem('vtt2_name', clean)
    else localStorage.removeItem('vtt2_name')
    location.reload()
  }, [])

  return {
    state, stateAs, me, error, apiStatus, apiFlash, profiles, profileRev, chat,
    mutate, roll, clearRolls, refetch, setName, chatSend, loadOlder, clearChat,
  }
}
