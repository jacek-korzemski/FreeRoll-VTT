import { assetBase, apiGet, fetchAssetText } from './api.js'

const MARK = 'vtt2'

function canEditWidget(widget, isGm) {
  return isGm || (!!widget.visible && !!widget.editable)
}

function exportsAllow(widget, key) {
  const ex = (widget.manifest && widget.manifest.exports) || []
  return ex.includes('*') || ex.includes(key)
}

function hasPatch(p) {
  return p && ((p.set && Object.keys(p.set).length) || (p.unset && p.unset.length))
}

/**
 * Host protokolu widgetow. Nie jest komponentem Reacta: trzyma okna iframe, odbiera postMessage
 * i rozmawia z gra przez kontekst (state, mutate, roll, ...), ktory App podaje przy kazdym renderze.
 */
export class Hub {
  constructor() {
    this.frames = new Map() // widgetId -> { win, el, ready, lastData, lastCanEdit, lastRolls }
    this.watchers = new Map()
    this.ctx = null
    this.lastEventId = null
    this.waiters = new Map()
    this.reqSeq = 0
    this.drag = null
    this.onMessage = this.onMessage.bind(this)
    this.onHostMove = this.onHostMove.bind(this)
    this.onHostUp = this.onHostUp.bind(this)
    window.addEventListener('message', this.onMessage)
  }

  destroy() {
    window.removeEventListener('message', this.onMessage)
  }

  attach(widgetId, win, el) {
    this.frames.set(widgetId, { win, el, ready: false, lastData: null, lastCanEdit: null, lastRolls: null })
  }

  detach(widgetId) {
    this.frames.delete(widgetId)
    this.watchers.forEach((w, id) => { if (w.widgetId === widgetId) this.watchers.delete(id) })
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

  sync(force = false) {
    const { state, me } = this.ctx || {}
    if (!state) return
    const isGm = !!me.isGm
    if (this.lastEventId === null) {
      this.lastEventId = state.events.reduce((m, e) => Math.max(m, e.id), 0)
    }
    const newEvents = state.events.filter((e) => e.id > this.lastEventId)
    if (newEvents.length) this.lastEventId = newEvents[newEvents.length - 1].id

    this.frames.forEach((f, id) => {
      if (!f.ready) return
      const w = state.widgets.find((x) => x.id === id)
      if (!w) return
      const dataJson = JSON.stringify(w.data || {})
      const canEdit = canEditWidget(w, isGm)
      if (force || dataJson !== f.lastData || canEdit !== f.lastCanEdit) {
        f.lastData = dataJson
        f.lastCanEdit = canEdit
        this.send(id, { t: 'state', data: w.data || {}, canEdit, widget: this.widgetInfo(w) })
      }
      if (w.manifest && w.manifest.rolls) {
        const key = state.rolls.length ? state.rolls[state.rolls.length - 1].id : 0
        if (force || key !== f.lastRolls) {
          f.lastRolls = key
          this.send(id, { t: 'rolls', rolls: state.rolls })
        }
      }
      newEvents.forEach((e) => {
        if (e.to && e.to !== w.alias && e.to !== w.id) return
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
    return { id: w.id, alias: w.alias, title: w.title }
  }

  resendState(widgetId) {
    const f = this.frames.get(widgetId)
    if (f) { f.lastData = null }
    this.sync()
  }

  readValue(aliasRef, key, requesterId) {
    const w = this.widgetByAlias(aliasRef)
    if (!w) return undefined
    if (w.id !== requesterId && !exportsAllow(w, key)) return undefined
    const data = w.data || {}
    return data[key]
  }

  // ------------------------------------------------------------------ wiadomosci od widgetow

  frameOf(source) {
    for (const [id, f] of this.frames) {
      if (f.win === source) return id
    }
    return null
  }

  async onMessage(e) {
    const m = e.data
    if (!m || m[MARK] !== 1 || !this.ctx || !this.ctx.state) return
    const id = this.frameOf(e.source)
    if (!id) return
    const w = this.widgetById(id)
    if (!w) return
    const isGm = !!this.ctx.me.isGm

    try {
      switch (m.t) {
        case 'ready': {
          const f = this.frames.get(id)
          f.ready = true
          f.lastData = JSON.stringify(w.data || {})
          f.lastCanEdit = canEditWidget(w, isGm)
          f.lastRolls = this.ctx.state.rolls.length ? this.ctx.state.rolls[this.ctx.state.rolls.length - 1].id : 0
          this.send(id, {
            t: 'init',
            cfg: {
              me: { role: isGm ? 'gm' : 'player', name: this.ctx.me.name || '' },
              widget: this.widgetInfo(w),
              manifest: w.manifest || {},
              assetBase: assetBase(),
            },
            data: w.data || {},
            canEdit: f.lastCanEdit,
            rolls: w.manifest && w.manifest.rolls ? this.ctx.state.rolls : [],
          })
          break
        }
        case 'state.patch':
          if (!canEditWidget(w, isGm)) break
          this.ctx.mutate([{ op: 'data', id, set: m.set || {}, unset: m.unset || [] }]).catch((err) => this.ctx.toast(err.message))
          break
        case 'roll':
          try {
            const r = await this.ctx.roll({ formula: m.formula, label: m.label, check: m.check, target: m.target })
            this.reply(id, m.id, r)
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
          this.reply(id, m.id, this.ctx.state.widgets.map((x) => ({
            id: x.id, alias: x.alias, title: x.title, exports: (x.manifest && x.manifest.exports) || [],
          })))
          break
        case 'assets.read':
          try {
            const text = await fetchAssetText(String(m.path))
            this.reply(id, m.id, m.as === 'json' ? JSON.parse(text) : text)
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

  startDrag(sourceId, m) {
    if (this.drag) this.finishDrag(true)
    const p = this.toHost(sourceId, m.x, m.y)
    this.drag = { id: m.dragId, sourceId, kind: m.kind, payload: m.payload, ghost: m.ghost || '', x: p.x, y: p.y, targetId: null }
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
      if (!canEditWidget(w, me.isGm)) return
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
    this.drag.targetId = this.hitTarget(x, y)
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
      this.send(d.sourceId, { t: 'drag.cancel', dragId: d.id })
      return
    }
    const target = this.widgetById(d.targetId)
    const dropRes = await this.ask(d.targetId, {
      t: 'drop', kind: d.kind, payload: d.payload, from: { id: source.id, alias: source.alias },
    })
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
