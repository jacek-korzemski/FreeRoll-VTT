import { assetBase, apiGet, apiPost, apiUpload, fetchAssetBinary, fetchAssetText, LANG } from './api.js'

const MARK = 'vtt2'

/**
 * Edycja danych widgetu. MG (i zakładka-spectator) wszystko. Gracz: własne widgety zawsze
 * (cudze udostępnione są tylko do odczytu), widgety stołu gdy widoczne i odblokowane.
 */
function canEditWidget(widget, me) {
  if (me && me.spectator) return true
  const isGm = !!(me && me.isGm)
  if (isGm) return true
  if (widget.owner) return widget.owner === (me && me.id)
  return !!widget.visible && !!widget.editable
}

/** W swoim widgecie gracz jest gospodarzem: widget dostaje `role: 'gm'` (jak MG na stole), więc ma swoje narzędzia. */
function mePayload(me, own = false) {
  const spectator = !!(me && me.spectator)
  return {
    role: own || (!spectator && me && me.isGm) ? 'gm' : 'player',
    name: (me && me.name) || '',
    id: (me && me.id) || '',
    spectator,
    actorName: (me && me.actorName) || '',
  }
}

function exportsAllow(widget, key) {
  if (key.startsWith('gm:') || key.startsWith('priv:') || key.startsWith('inbox:')) return false
  const ex = (widget.manifest && widget.manifest.exports) || []
  return ex.includes('*') || ex.includes(key)
}

function exportsAll(widget) {
  const ex = (widget.manifest && widget.manifest.exports) || []
  if (!ex.length) return undefined
  const data = widget.data || {}
  const allowAll = ex.includes('*')
  const out = {}
  Object.keys(data).forEach((k) => {
    if (k.startsWith('gm:') || k.startsWith('priv:') || k.startsWith('inbox:')) return
    if (allowAll || ex.includes(k)) out[k] = data[k]
  })
  return out
}

function hasPatch(p) {
  return p && ((p.set && Object.keys(p.set).length) || (p.unset && p.unset.length) || (p.push && Object.keys(p.push).length))
}

const TOOL_IDS = new Set(['place-element', 'place-token', 'erase-token', 'erase-element', 'edit-element', 'ping'])

/** Kursor klienta. Nie idzie do state.json. owner zostaje w hoście, żeby zamknięcie ramki zerowało narzędzie. */
function sanitizeTool(raw, owner) {
  if (!raw || typeof raw !== 'object' || !TOOL_IDS.has(raw.id)) return null
  const tool = { id: raw.id, owner }
  if (raw.id === 'place-element' || raw.id === 'place-token') {
    const src = raw.asset && typeof raw.asset.src === 'string' ? raw.asset.src : ''
    if (!src || src.length > 400 || src.includes('..') || /[\u0000-\u001f\\]/.test(src)) return null
    const name = raw.asset && typeof raw.asset.name === 'string' ? raw.asset.name.slice(0, 120) : ''
    tool.asset = { src, name }
  }
  return tool
}

function binaryPayload(raw) {
  if (raw instanceof ArrayBuffer) return raw
  if (ArrayBuffer.isView(raw)) {
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
  return null
}

function splitAssetPath(raw) {
  const path = String(raw || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = path.split('/').filter(Boolean)
  const name = parts.pop() || ''
  if (!name || name.length > 120 || parts.length > 12) throw new Error('Nieprawidłowa ścieżka pliku')
  if (parts.some((part) => part === '.' || part === '..' || part.startsWith('.')) || name.startsWith('.')) {
    throw new Error('Nieprawidłowa ścieżka pliku')
  }
  return { dir: parts.join('/'), name }
}

function cleanDownloadName(raw) {
  const name = String(raw || 'download.bin').replace(/[\\/]+/g, '_').replace(/[\u0000-\u001f]/g, '').trim()
  return (name || 'download.bin').slice(0, 120)
}

function sanitizeHotkeys(list) {
  if (!Array.isArray(list)) return []
  const out = []
  list.slice(0, 40).forEach((b) => {
    if (!b || typeof b.id !== 'string' || typeof b.code !== 'string') return
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(b.id) || !/^[A-Za-z0-9]{1,32}$/.test(b.code)) return
    out.push({
      id: b.id,
      code: b.code,
      alt: !!b.alt,
      ctrl: !!b.ctrl,
      shift: !!b.shift,
      meta: !!b.meta,
    })
  })
  return out
}

function sameHotkey(a, b) {
  return !!a && !!b && a.code === b.code && !!a.alt === !!b.alt && !!a.ctrl === !!b.ctrl
    && !!a.shift === !!b.shift && !!a.meta === !!b.meta
}

/** Zapis, kasowanie i pobranie pliku idą sesją MG. Widget gracza (także oglądany przez MG) tego nie dostaje. */
function canTransferFiles(widget, me) {
  if (!widget || !me || me.spectator) return false
  if (!(me.isGm || me.realGm)) return false
  return !widget.owner
}

/**
 * Host protokolu widgetow. Nie jest komponentem Reacta: trzyma okna iframe, odbiera postMessage
 * i rozmawia z gra przez kontekst (state, mutate, roll, ...), ktory App podaje przy kazdym renderze.
 */
export class Hub {
  constructor() {
    this.frames = new Map() // widgetId -> { win, el, ready, lastData, lastCanEdit, lastRolls, lastMeta, lastWidgets }
    this.watchers = new Map()
    this.ctx = null
    this.lastEventId = null
    this.waiters = new Map()
    this.reqSeq = 0
    this.drag = null
    this.tool = null
    this.hotkeySig = ''
    this.hotkeySigAt = 0
    this.hotkeyHeld = null
    this.hotkeyHeldAt = 0
    this.hotkeyCoolCombo = null
    this.hotkeyCoolUntil = 0
    this.onMessage = this.onMessage.bind(this)
    this.onHostMove = this.onHostMove.bind(this)
    this.onHostUp = this.onHostUp.bind(this)
    this.onKeyDown = this.onKeyDown.bind(this)
    this.onHostKeyDown = (e) => this.onHostKey(e, true)
    this.onHostKeyUp = (e) => this.onHostKey(e, false)
    window.addEventListener('message', this.onMessage)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keydown', this.onHostKeyDown)
    window.addEventListener('keyup', this.onHostKeyUp)
  }

  destroy() {
    window.removeEventListener('message', this.onMessage)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keydown', this.onHostKeyDown)
    window.removeEventListener('keyup', this.onHostKeyUp)
  }

  onKeyDown(e) {
    if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || !this.tool) return
    const tag = e.target && e.target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    this.clearTool()
  }

  onHostKey(e, down) {
    const tag = e.target && e.target.tagName
    if (tag === 'IFRAME') return
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!(e.target && e.target.isContentEditable)
    this.routeHotkey({
      down,
      code: e.code,
      alt: e.altKey,
      ctrl: e.ctrlKey,
      shift: e.shiftKey,
      meta: e.metaKey,
      repeat: e.repeat,
      typing,
    })
  }

  hotkeysSuspended() {
    const now = Date.now()
    let on = false
    this.frames.forEach((f) => {
      if (f.hotkeysSuspend && now - (f.hotkeysSuspendAt || 0) < 8000) on = true
    })
    return on
  }

  matchHotkey(combo) {
    let best = null
    this.frames.forEach((f, widgetId) => {
      const list = f.hotkeys || []
      for (let i = 0; i < list.length; i++) {
        if (!sameHotkey(list[i], combo)) continue
        if (!best || (f.hotkeysAt || 0) >= best.at) best = { widgetId, id: list[i].id, at: f.hotkeysAt || 0 }
        break
      }
    })
    return best
  }

  /**
   * Jeden skrót = jeden rzut. Repeat (przytrzymanie) jest ignorowany, a po puszczeniu
   * ten sam skrót ma 450 ms przerwy, żeby odbicie klawisza nie odpaliło go drugi raz.
   */
  routeHotkey(ev) {
    const code = String((ev && ev.code) || '')
    if (!code || code === 'Escape' || code.length > 32) return
    const combo = {
      code,
      alt: !!ev.alt,
      ctrl: !!ev.ctrl,
      shift: !!ev.shift,
      meta: !!ev.meta,
    }
    const now = Date.now()
    const sig = code
      + (combo.alt ? 'a' : '')
      + (combo.ctrl ? 'c' : '')
      + (combo.shift ? 's' : '')
      + (combo.meta ? 'm' : '')
      + (ev.down ? 'd' : 'u')
      + (ev.repeat ? 'r' : '')
    if (this.hotkeySig === sig && now - this.hotkeySigAt < 50) return
    this.hotkeySig = sig
    this.hotkeySigAt = now
    if (ev.typing || this.hotkeysSuspended()) return
    if (!ev.down) {
      if (this.hotkeyHeld && sameHotkey(this.hotkeyHeld, combo)) {
        this.hotkeyHeld = null
        this.hotkeyCoolCombo = combo
        this.hotkeyCoolUntil = now + 450
      }
      return
    }
    if (ev.repeat) return
    if (this.hotkeyHeld && sameHotkey(this.hotkeyHeld, combo) && now - this.hotkeyHeldAt < 800) return
    if (this.hotkeyCoolCombo && sameHotkey(this.hotkeyCoolCombo, combo) && now < this.hotkeyCoolUntil) return
    const hit = this.matchHotkey(combo)
    if (!hit) return
    this.hotkeyHeld = combo
    this.hotkeyHeldAt = now
    this.hotkeyCoolCombo = combo
    this.hotkeyCoolUntil = now + 450
    this.send(hit.widgetId, { t: 'hotkey', id: hit.id })
  }

  setPanHandler(fn) {
    this.onPan = fn || null
  }

  attach(widgetId, win, el) {
    const prev = this.frames.get(widgetId)
    if (prev && prev.win === win) return
    // load srcdoc potrafi podmienić okno już po 'ready'. Nie zeruj wtedy synchronizacji,
    // bo widget nie wyśle drugiego 'ready' i polling przestanie dosyłać rzuty i dane.
    this.frames.set(widgetId, {
      win,
      el,
      ready: prev ? prev.ready : false,
      lastData: prev ? prev.lastData : null,
      lastCanEdit: prev ? prev.lastCanEdit : null,
      lastRolls: prev ? prev.lastRolls : null,
      lastMeta: prev ? prev.lastMeta : null,
      lastWidgets: prev ? prev.lastWidgets : null,
      lastChat: prev ? prev.lastChat : null,
      // To samo okno po podmianie referencji nie wysyła skrótów drugi raz.
      hotkeys: prev && prev.hotkeys ? prev.hotkeys : [],
      hotkeysAt: prev ? prev.hotkeysAt || 0 : 0,
      hotkeysSuspend: prev ? !!prev.hotkeysSuspend : false,
      hotkeysSuspendAt: prev ? prev.hotkeysSuspendAt || 0 : 0,
    })
    if (prev && prev.ready) this.sync(true)
  }

  detach(widgetId) {
    this.frames.delete(widgetId)
    this.watchers.forEach((w, id) => { if (w.widgetId === widgetId) this.watchers.delete(id) })
    if (this.tool && this.tool.owner === widgetId) this.clearTool()
  }

  clearTool() {
    if (!this.tool) return
    this.tool = null
    this.broadcastTool()
  }

  setTool(widgetId, raw) {
    const next = sanitizeTool(raw, widgetId)
    if (!next) {
      this.send(widgetId, { t: 'tool', tool: this.tool })
      return
    }
    if (this.tool && this.tool.id === next.id && this.tool.owner === next.owner
      && JSON.stringify(this.tool.asset || null) === JSON.stringify(next.asset || null)) return
    this.tool = next
    this.broadcastTool()
  }

  broadcastTool() {
    this.frames.forEach((f, id) => {
      if (!f.ready) return
      this.send(id, { t: 'tool', tool: this.tool })
    })
  }

  widgetById(id) {
    return this.ctx && this.ctx.state ? this.ctx.state.widgets.find((w) => w.id === id) : null
  }

  widgetByAlias(ref) {
    if (!this.ctx || !this.ctx.state) return null
    return this.ctx.state.widgets.find((w) => w.alias === ref || w.id === ref) || null
  }

  send(widgetId, msg) {
    const f = this.frames.get(widgetId)
    if (!f || !f.win) return
    f.win.postMessage({ ...msg, [MARK]: 1 }, '*')
  }

  reply(widgetId, id, value, error) {
    this.send(widgetId, { t: 'reply', id, value, error })
  }

  /** Wywolywane przy kazdej zmianie stanu / kontekstu. Wysyla do widgetow tylko to, co sie zmienilo. */
  setContext(ctx) {
    this.ctx = ctx
    this.sync()
  }

  widgetsList() {
    if (!this.ctx || !this.ctx.state) return []
    return this.ctx.state.widgets.map((x) => ({
      id: x.id, alias: x.alias, title: x.title, src: x.src, exports: (x.manifest && x.manifest.exports) || [],
    }))
  }

  metaPayload(w) {
    const { state, me } = this.ctx || {}
    const own = !!(w && w.owner) && w.owner === (me && me.id)
    return {
      me: mePayload(me, own),
      players: (state && state.players) || [],
      banner: (state && state.banner) || null,
    }
  }

  chatKey(chat) {
    if (!chat) return ''
    const first = chat.messages && chat.messages.length ? chat.messages[0].seq : 0
    const last = chat.messages && chat.messages.length ? chat.messages[chat.messages.length - 1].seq : 0
    return [chat.epoch || 0, chat.seq || 0, chat.messages ? chat.messages.length : 0, first, last, chat.more ? 1 : 0].join(':')
  }

  sync(force = false) {
    const { state, me } = this.ctx || {}
    if (!state || !me) return
    const isGm = !!me.isGm
    const chat = this.ctx.chat
    const chatSig = this.chatKey(chat)
    if (this.lastEventId === null) {
      this.lastEventId = state.events.reduce((m, e) => Math.max(m, e.id), 0)
    }
    const newEvents = state.events.filter((e) => e.id > this.lastEventId)
    if (newEvents.length) this.lastEventId = newEvents[newEvents.length - 1].id

    const wlist = this.widgetsList()
    const wlistJson = JSON.stringify(wlist)

    this.frames.forEach((f, id) => {
      if (!f.ready) return
      const w = state.widgets.find((x) => x.id === id)
      if (!w) return
      const dataJson = JSON.stringify(w.data || {})
      const canEdit = canEditWidget(w, me)
      if (force || dataJson !== f.lastData || canEdit !== f.lastCanEdit) {
        f.lastData = dataJson
        f.lastCanEdit = canEdit
        this.send(id, { t: 'state', data: w.data || {}, canEdit, widget: this.widgetInfo(w) })
      }
      const meta = this.metaPayload(w)
      const metaJson = JSON.stringify(meta)
      if (force || metaJson !== f.lastMeta) {
        f.lastMeta = metaJson
        this.send(id, { t: 'meta', ...meta })
      }
      if (force || wlistJson !== f.lastWidgets) {
        f.lastWidgets = wlistJson
        this.send(id, { t: 'widgets.changed', widgets: wlist })
      }
      if (w.manifest && w.manifest.chat) {
        if (force || chatSig !== f.lastChat) {
          f.lastChat = chatSig
          this.send(id, {
            t: 'chat',
            messages: (chat && chat.messages) || [],
            more: !!(chat && chat.more),
            seq: chat ? chat.seq : 0,
            epoch: chat ? chat.epoch : 0,
          })
        }
      }
      if (w.manifest && w.manifest.rolls) {
        const last = state.rolls.length ? state.rolls[state.rolls.length - 1] : null
        const key = state.rolls.length + ':' + (last ? last.id : 0)
        if (force || key !== f.lastRolls) {
          f.lastRolls = key
          this.send(id, { t: 'rolls', rolls: state.rolls })
        }
      }
      newEvents.forEach((e) => {
        if (e.to === '@gm') { if (!isGm) return }
        else if (e.to && e.to !== w.alias && e.to !== w.id) return
        this.send(id, { t: 'event', topic: e.topic, data: e.data, eventId: e.id })
      })
    })

    this.watchers.forEach((watch, watchId) => {
      const value = this.readValue(watch.alias, watch.key, watch.widgetId)
      const json = JSON.stringify(value === undefined ? null : value)
      if (json !== watch.last) {
        watch.last = json
        this.send(watch.widgetId, { t: 'watch.value', watchId, value })
      }
    })
  }

  widgetInfo(w) {
    const me = this.ctx && this.ctx.me
    return { id: w.id, alias: w.alias, title: w.title, own: !!w.owner && w.owner === (me && me.id), share: w.share || '' }
  }

  resendState(widgetId) {
    const f = this.frames.get(widgetId)
    if (f) { f.lastData = null }
    this.sync()
  }

  readValue(aliasRef, key, requesterId) {
    const w = this.widgetByAlias(aliasRef)
    if (!w) return undefined
    if (key === '*') {
      if (w.id === requesterId) {
        const out = {}
        Object.entries(w.data || {}).forEach(([k, v]) => {
          if (!k.startsWith('gm:') && !k.startsWith('priv:') && !k.startsWith('inbox:')) out[k] = v
        })
        return out
      }
      return exportsAll(w)
    }
    if (w.id !== requesterId && !exportsAllow(w, key)) return undefined
    const data = w.data || {}
    return data[key]
  }

  // ------------------------------------------------------------------ wiadomosci od widgetow

  frameOf(source) {
    for (const [id, f] of this.frames) {
      if (f.win === source) return id
    }
    // Okno srcdoc w sandboxie bywa inne niz to zapisane przy pierwszym attach.
    const el = [...document.querySelectorAll('iframe[data-wid]')].find((frame) => {
      try { return frame.contentWindow === source } catch (err) { return false }
    })
    if (!el) return null
    const id = el.getAttribute('data-wid')
    this.attach(id, source, el)
    return id
  }

  async onMessage(e) {
    const m = e.data
    if (!m || m[MARK] !== 1 || !this.ctx || !this.ctx.state) return
    const id = this.frameOf(e.source)
    if (!id) return
    const w = this.widgetById(id)
    if (!w) return
    const me = this.ctx.me

    try {
      switch (m.t) {
        case 'ready': {
          const f = this.frames.get(id)
          f.ready = true
          f.lastData = JSON.stringify(w.data || {})
          f.lastCanEdit = canEditWidget(w, me)
          const meta = this.metaPayload(w)
          f.lastMeta = JSON.stringify(meta)
          const wlist = this.widgetsList()
          f.lastWidgets = JSON.stringify(wlist)
          const rollsNow = this.ctx.state.rolls
          const lastNow = rollsNow.length ? rollsNow[rollsNow.length - 1] : null
          f.lastRolls = rollsNow.length + ':' + (lastNow ? lastNow.id : 0)
          this.send(id, {
            t: 'init',
            cfg: {
              me: meta.me,
              widget: this.widgetInfo(w),
              manifest: w.manifest || {},
              assetBase: assetBase(),
              lang: LANG,
              imageBase: new URL('widgets/l5r/', location.href).href,
            },
            data: w.data || {},
            canEdit: f.lastCanEdit,
            rolls: w.manifest && w.manifest.rolls ? this.ctx.state.rolls : [],
            chat: w.manifest && w.manifest.chat && this.ctx.chat ? this.ctx.chat.messages : [],
            chatMore: !!(w.manifest && w.manifest.chat && this.ctx.chat && this.ctx.chat.more),
            players: meta.players,
            banner: meta.banner,
            widgets: wlist,
            tool: this.tool,
          })
          break
        }
        case 'tool.set':
          this.setTool(id, m.tool)
          break
        case 'tool.clear':
          this.clearTool()
          break
        case 'key':
          if (m.key === 'Escape') this.clearTool()
          break
        case 'hotkeys': {
          const f = this.frames.get(id)
          if (f) {
            f.hotkeys = sanitizeHotkeys(m.bindings)
            f.hotkeysAt = Date.now()
          }
          break
        }
        case 'hotkeys-suspend': {
          const f = this.frames.get(id)
          if (f) {
            f.hotkeysSuspend = !!m.on
            f.hotkeysSuspendAt = Date.now()
          }
          break
        }
        case 'hotkey-event':
          this.routeHotkey({
            down: !!m.down,
            code: m.code,
            alt: !!m.alt,
            ctrl: !!m.ctrl,
            shift: !!m.shift,
            meta: !!m.meta,
            repeat: !!m.repeat,
            typing: !!m.typing,
          })
          break
        case 'pan':
          if (this.onPan) this.onPan(m)
          break
        case 'state.patch': {
          if (!canEditWidget(w, me)) break
          const op = { op: 'data', id }
          if (m.set && Object.keys(m.set).length) op.set = m.set
          if (m.unset && m.unset.length) op.unset = m.unset
          if (m.expect && Object.keys(m.expect).length) op.expect = m.expect
          if (m.push && Object.keys(m.push).length) op.push = m.push
          this.ctx.mutate([op]).catch((err) => this.ctx.toast(err.message))
          break
        }
        case 'state.commit': {
          if (!canEditWidget(w, me)) {
            this.reply(id, m.id, null, 'Widget jest zablokowany')
            break
          }
          const op = { op: 'data', id }
          if (m.set && Object.keys(m.set).length) op.set = m.set
          if (m.unset && m.unset.length) op.unset = m.unset
          if (m.expect && Object.keys(m.expect).length) op.expect = m.expect
          if (m.push && Object.keys(m.push).length) op.push = m.push
          try {
            await this.ctx.mutate([op])
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        }
        case 'banner.set':
          try {
            await this.ctx.mutate([{ op: 'banner', scope: id, banner: m.banner ?? null }])
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'focus':
          if (this.ctx.onFocus) this.ctx.onFocus(id)
          break
        case 'roll':
          try {
            const body = m.type === 'l5r'
              ? { type: 'l5r', label: m.label, dice: m.dice, totals: m.totals }
              : m.type === 'fate'
                ? { type: 'fate', count: m.count, modifier: m.modifier }
                : { formula: m.formula, label: m.label, check: m.check, target: m.target }
            if (m.name) body.name = m.name
            const r = await this.ctx.roll(body)
            this.reply(id, m.id, r)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'rolls.clear':
          try {
            await this.ctx.clearRolls()
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'read':
          this.reply(id, m.id, this.readValue(m.alias, m.key, id) ?? null)
          break
        case 'watch':
          this.watchers.set(m.watchId, { widgetId: id, alias: m.alias, key: m.key, last: null })
          this.reply(id, m.id, true)
          this.sync()
          break
        case 'unwatch':
          this.watchers.delete(m.watchId)
          break
        case 'widgets':
          this.reply(id, m.id, this.widgetsList())
          break
        case 'assets.read':
          try {
            if (m.as === 'binary') {
              this.reply(id, m.id, await fetchAssetBinary(String(m.path)))
            } else {
              const text = await fetchAssetText(String(m.path))
              this.reply(id, m.id, m.as === 'json' ? JSON.parse(text) : text)
            }
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'assets.pick':
          this.reply(id, m.id, await this.ctx.pickAsset(m.types || []))
          break
        case 'assets.list':
          try {
            const res = await apiGet('assets-list')
            this.reply(id, m.id, res.entries)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'assets.upload':
          try {
            if (!canTransferFiles(w, me)) throw new Error('Tylko MG')
            const bytes = binaryPayload(m.data)
            if (!bytes || bytes.byteLength < 1) throw new Error('Brak danych pliku')
            if (bytes.byteLength > 20 * 1024 * 1024) throw new Error('Plik jest za duży (max 20 MB)')
            const target = splitAssetPath(m.path)
            const type = typeof m.type === 'string' && m.type.length < 120 ? m.type : 'application/octet-stream'
            const res = await apiUpload(new Blob([bytes], { type }), target.dir, target.name)
            this.reply(id, m.id, res.path)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'assets.remove':
          try {
            if (!canTransferFiles(w, me)) throw new Error('Tylko MG')
            const target = splitAssetPath(m.path)
            const path = target.dir ? target.dir + '/' + target.name : target.name
            if (path === 'global' || path.startsWith('global/')) throw new Error('Biblioteka globalna jest tylko do odczytu')
            await apiPost('asset-delete', { path })
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'download':
          try {
            if (!canTransferFiles(w, me)) throw new Error('Tylko MG')
            const bytes = binaryPayload(m.data)
            if (!bytes || bytes.byteLength < 1) throw new Error('Brak danych pliku')
            if (bytes.byteLength > 64 * 1024 * 1024) throw new Error('Plik jest za duży')
            const frame = this.frames.get(id)
            const now = Date.now()
            if (frame && frame.nextDownloadAt && now < frame.nextDownloadAt) throw new Error('Poczekaj chwilę przed kolejnym pobraniem')
            if (frame) frame.nextDownloadAt = now + 500
            const type = typeof m.type === 'string' && m.type.length < 120 ? m.type : 'application/octet-stream'
            const url = URL.createObjectURL(new Blob([bytes], { type }))
            const link = document.createElement('a')
            link.href = url
            link.download = cleanDownloadName(m.name)
            document.body.appendChild(link)
            link.click()
            link.remove()
            setTimeout(() => URL.revokeObjectURL(url), 5000)
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'chat.send':
          try {
            const message = await this.ctx.chatSend({ text: m.text, to: m.to || '', toName: m.toName || '' })
            this.reply(id, m.id, message)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'chat.older':
          try {
            const older = await this.ctx.loadOlder()
            this.reply(id, m.id, older)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'chat.clear':
          try {
            await this.ctx.clearChat()
            this.reply(id, m.id, true)
          } catch (err) {
            this.reply(id, m.id, null, err.message)
          }
          break
        case 'emit':
          this.ctx.mutate([{ op: 'emit', topic: m.topic, data: m.data ?? null, scope: id, to: m.to || null }]).catch((err) => this.ctx.toast(err.message))
          break
        case 'drag.start':
          this.startDrag(id, m)
          break
        case 'drag.move':
          if (this.drag && this.drag.id === m.dragId) {
            const p = this.toHost(id, m.x, m.y)
            this.moveDrag(p.x, p.y)
          }
          break
        case 'drag.up':
          if (this.drag && this.drag.id === m.dragId) {
            const p = this.toHost(id, m.x, m.y)
            this.moveDrag(p.x, p.y)
            this.finishDrag(!!m.cancel)
          }
          break
        case 'drop.result':
        case 'commit.result': {
          const waiter = this.waiters.get(m.reqId)
          if (waiter) { this.waiters.delete(m.reqId); waiter(m) }
          break
        }
        default:
          break
      }
    } catch (err) {
      console.error('[hub]', err)
    }
  }

  // ------------------------------------------------------------------ przeciaganie miedzy widgetami

  toHost(widgetId, x, y) {
    const f = this.frames.get(widgetId)
    const rect = f && f.el ? f.el.getBoundingClientRect() : { left: 0, top: 0 }
    return { x: rect.left + (x || 0), y: rect.top + (y || 0) }
  }

  toFrame(widgetId, x, y) {
    const f = this.frames.get(widgetId)
    const rect = f && f.el ? f.el.getBoundingClientRect() : { left: 0, top: 0 }
    return { x: x - rect.left, y: y - rect.top }
  }

  clearHover(widgetId, kind) {
    if (!widgetId) return
    this.send(widgetId, { t: 'drag.hover', kind, active: false })
  }

  startDrag(sourceId, m) {
    if (this.drag) this.finishDrag(true)
    const p = this.toHost(sourceId, m.x, m.y)
    this.drag = { id: m.dragId, sourceId, kind: m.kind, payload: m.payload, ghost: m.ghost || '', x: p.x, y: p.y, targetId: null, hoverSig: '' }
    window.addEventListener('pointermove', this.onHostMove, true)
    window.addEventListener('pointerup', this.onHostUp, true)
    window.addEventListener('pointercancel', this.onHostUp, true)
    this.publishDrag()
  }

  onHostMove(e) { this.moveDrag(e.clientX, e.clientY) }
  onHostUp(e) { this.moveDrag(e.clientX, e.clientY); this.finishDrag(e.type === 'pointercancel') }

  hitTarget(x, y) {
    const { state, me } = this.ctx
    let best = null
    let bestZ = -Infinity
    this.frames.forEach((f, id) => {
      if (!this.drag || id === this.drag.sourceId || !f.ready || !f.el) return
      const w = state.widgets.find((s) => s.id === id)
      if (!w) return
      const accepts = (w.manifest && w.manifest.accepts) || []
      if (!accepts.includes(this.drag.kind) && !accepts.includes('*')) return
      if (!canEditWidget(w, me)) return
      const rect = f.el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return
      const shell = f.el.closest('[data-widget-shell]')
      const z = shell ? Number(getComputedStyle(shell).zIndex) || 0 : 0
      if (z >= bestZ) { best = id; bestZ = z }
    })
    return best
  }

  moveDrag(x, y) {
    if (!this.drag) return
    this.drag.x = x
    this.drag.y = y
    const prev = this.drag.targetId
    this.drag.targetId = this.hitTarget(x, y)
    if (prev && prev !== this.drag.targetId) this.clearHover(prev, this.drag.kind)
    if (this.drag.targetId) {
      const local = this.toFrame(this.drag.targetId, x, y)
      const sig = this.drag.targetId + ':' + Math.round(local.x) + ':' + Math.round(local.y)
      if (sig !== this.drag.hoverSig) {
        this.drag.hoverSig = sig
        this.send(this.drag.targetId, {
          t: 'drag.hover',
          kind: this.drag.kind,
          payload: this.drag.payload,
          active: true,
          x: local.x,
          y: local.y,
        })
      }
    } else {
      this.drag.hoverSig = ''
    }
    this.publishDrag()
  }

  publishDrag() {
    if (this.ctx && this.ctx.onDrag) {
      this.ctx.onDrag(this.drag ? { ghost: this.drag.ghost, x: this.drag.x, y: this.drag.y, targetId: this.drag.targetId } : null)
    }
  }

  ask(widgetId, msg, timeoutMs = 3000) {
    return new Promise((resolve) => {
      const reqId = 'r' + (++this.reqSeq)
      const timer = setTimeout(() => { this.waiters.delete(reqId); resolve({ ok: false, timeout: true }) }, timeoutMs)
      this.waiters.set(reqId, (m) => { clearTimeout(timer); resolve(m) })
      this.send(widgetId, { ...msg, reqId })
    })
  }

  async finishDrag(cancelled) {
    const d = this.drag
    if (!d) return
    window.removeEventListener('pointermove', this.onHostMove, true)
    window.removeEventListener('pointerup', this.onHostUp, true)
    window.removeEventListener('pointercancel', this.onHostUp, true)
    this.drag = null
    this.publishDrag()

    const source = this.widgetById(d.sourceId)
    if (cancelled || !d.targetId || !source) {
      this.clearHover(d.targetId, d.kind)
      this.send(d.sourceId, { t: 'drag.cancel', dragId: d.id })
      return
    }
    const target = this.widgetById(d.targetId)
    const local = this.toFrame(d.targetId, d.x, d.y)
    const dropRes = await this.ask(d.targetId, {
      t: 'drop', kind: d.kind, payload: d.payload, from: { id: source.id, alias: source.alias },
      x: local.x, y: local.y,
    })
    this.clearHover(d.targetId, d.kind)
    if (!dropRes.ok) {
      this.resendState(d.targetId)
      this.send(d.sourceId, { t: 'drag.cancel', dragId: d.id })
      return
    }
    const commitRes = await this.ask(d.sourceId, { t: 'drag.commit', dragId: d.id })
    if (!commitRes.ok) {
      this.resendState(d.targetId)
      this.resendState(d.sourceId)
      return
    }
    const ops = []
    if (hasPatch(dropRes.patch)) ops.push({ op: 'data', id: target.id, ...dropRes.patch })
    if (hasPatch(commitRes.patch)) ops.push({ op: 'data', id: source.id, ...commitRes.patch })
    if (!ops.length) return
    try {
      await this.ctx.mutate(ops)
    } catch (err) {
      this.ctx.toast(err.status === 409 ? this.ctx.t('stateChanged') : err.message)
      this.resendState(d.targetId)
      this.resendState(d.sourceId)
    }
  }
}
