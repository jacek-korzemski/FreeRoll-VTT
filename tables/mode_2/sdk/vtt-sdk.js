/**
 * FreeRoll mode_2 - SDK widgetu (window.VTT).
 *
 * Host wstrzykuje ten plik do kazdego widgetu jako pierwszy <script>. Widget dziala w
 * <iframe sandbox="allow-scripts"> i rozmawia z hostem wylacznie przez postMessage.
 * Dokumentacja: docs/mode_2-widgets-pl.md / docs/mode_2-widgets-en.md
 */
(function () {
  'use strict';
  if (window.VTT) return;

  var MARK = 'vtt2';
  var pending = {};
  var seq = 0;
  var ready = false;
  var readyCbs = [];

  var cfg = { me: { role: 'player', name: '', id: '' }, widget: {}, manifest: {}, assetBase: '' };
  var data = {};
  var canEdit = false;
  var rollsCache = [];
  var playersCache = [];
  var bannerCache = null;
  var widgetsCache = [];

  var chatCache = [];
  var chatMore = false;
  var chatCbs = [];
  var changeCbs = [];
  var permCbs = [];
  var rollCbs = [];
  var playerCbs = [];
  var bannerCbs = [];
  var widgetListCbs = [];
  var eventCbs = {};
  var watchCbs = {};
  var dropHandlers = {};
  var hoverHandlers = {};
  var dragSessions = {};
  var txn = null;
  var toolCache = null;
  var toolCbs = [];
  var hotkeyCbs = [];
  var TOOL_IDS = {
    'place-element': 1,
    'place-token': 1,
    'erase-token': 1,
    'erase-element': 1,
    'edit-element': 1,
    'ping': 1
  };

  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }
  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  function post(msg) {
    msg[MARK] = 1;
    parent.postMessage(msg, '*');
  }
  function request(t, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      var msg = payload || {};
      msg.t = t;
      msg.id = id;
      post(msg);
    });
  }
  function fire(list, a, b, c) {
    list.slice().forEach(function (fn) {
      try { fn(a, b, c); } catch (e) { console.error(e); }
    });
  }

  // ------------------------------------------------------------ stan widgetu

  function applyRemote(next) {
    var changes = {};
    var any = false;
    Object.keys(next).forEach(function (k) {
      if (!same(data[k], next[k])) { changes[k] = clone(next[k]); any = true; }
    });
    Object.keys(data).forEach(function (k) {
      if (!(k in next)) { changes[k] = undefined; any = true; }
    });
    data = clone(next) || {};
    if (any) fire(changeCbs, changes, data);
  }

  function writeLocal(set, unset) {
    var changes = {};
    Object.keys(set).forEach(function (k) {
      if (!same(data[k], set[k])) { changes[k] = clone(set[k]); }
      data[k] = clone(set[k]);
    });
    unset.forEach(function (k) {
      if (k in data) { delete data[k]; changes[k] = undefined; }
    });
    return changes;
  }

  function commitState(set, unset) {
    if (!canEdit) {
      console.warn('[VTT] widget jest zablokowany - zapis pominiety');
      return false;
    }
    if (txn) {
      // w transakcji (drop / commit) zapisy ida do paczki, a nie osobnym POST-em
      Object.keys(set).forEach(function (k) {
        if (!(k in txn.expect)) { txn.expect[k] = clone(data[k]); txn.prev[k] = clone(data[k]); txn.had[k] = k in data; }
        txn.set[k] = clone(set[k]);
      });
      unset.forEach(function (k) {
        if (!(k in txn.expect)) { txn.expect[k] = clone(data[k]); txn.prev[k] = clone(data[k]); txn.had[k] = k in data; }
        txn.unset.push(k);
        delete txn.set[k];
      });
    } else {
      post({ t: 'state.patch', set: clone(set), unset: unset });
    }
    var changes = writeLocal(set, unset);
    if (Object.keys(changes).length) fire(changeCbs, changes, data);
    return true;
  }

  function runInTxn(fn) {
    var local = { set: {}, unset: [], expect: {}, prev: {}, had: {} };
    txn = local;
    var out;
    try {
      out = fn();
    } catch (e) {
      txn = null;
      revert(local);
      return Promise.resolve({ ok: false, error: String(e) });
    }
    return Promise.resolve(out).then(function (res) {
      txn = null;
      if (res === false) { revert(local); return { ok: false }; }
      return { ok: true, patch: { set: local.set, unset: local.unset, expect: local.expect } };
    }, function (e) {
      txn = null;
      revert(local);
      return { ok: false, error: String(e) };
    });
  }

  function revert(local) {
    var changes = {};
    Object.keys(local.prev).forEach(function (k) {
      if (local.had[k]) { data[k] = clone(local.prev[k]); } else { delete data[k]; }
      changes[k] = clone(local.prev[k]);
    });
    if (Object.keys(changes).length) fire(changeCbs, changes, data);
  }

  var state = {
    get: function (key, fallback) { return key in data ? clone(data[key]) : fallback; },
    all: function () { return clone(data); },
    set: function (key, value) {
      var set = {};
      if (key && typeof key === 'object') { set = key; } else { set[key] = value; }
      return commitState(set, []);
    },
    patch: function (obj) { return commitState(obj || {}, []); },
    unset: function (key) { return commitState({}, Array.isArray(key) ? key : [key]); },
    push: function (key, value, opts) {
      if (!canEdit) {
        console.warn('[VTT] widget jest zablokowany - zapis pominiety');
        return Promise.resolve(false);
      }
      opts = opts || {};
      var limit = opts.limit ? Math.max(1, Math.min(500, parseInt(opts.limit, 10) || 200)) : 200;
      var pushObj = {};
      pushObj[key] = { value: clone(value), limit: limit };
      if (!String(key).startsWith('inbox:')) {
        var arr = Array.isArray(data[key]) ? clone(data[key]) : [];
        arr.push(clone(value));
        if (arr.length > limit) arr = arr.slice(-limit);
        var changes = writeLocal((function () { var s = {}; s[key] = arr; return s; })(), []);
        if (Object.keys(changes).length) fire(changeCbs, changes, data);
      }
      return request('state.commit', { push: pushObj });
    },
    commit: function (spec) {
      if (!canEdit) {
        return Promise.reject(new Error('Widget jest zablokowany'));
      }
      spec = spec || {};
      var payload = {};
      if (spec.set) payload.set = clone(spec.set);
      if (spec.unset) payload.unset = Array.isArray(spec.unset) ? spec.unset.slice() : [spec.unset];
      if (spec.expect) payload.expect = clone(spec.expect);
      if (spec.push) payload.push = clone(spec.push);
      return request('state.commit', payload).then(function (res) {
        if (payload.set || payload.unset) {
          var changes = writeLocal(payload.set || {}, payload.unset || []);
          if (Object.keys(changes).length) fire(changeCbs, changes, data);
        }
        return res;
      });
    },
    onChange: function (fn) { changeCbs.push(fn); return function () { changeCbs = changeCbs.filter(function (f) { return f !== fn; }); }; }
  };

  // ------------------------------------------------------------ formuly i @pola

  function isDice(str) { return /\d*d\d+/i.test(String(str)); }
  function truthy(v) { return v === true || v === 'on' || v === 'true' || (typeof v === 'number' && v !== 0) || (typeof v === 'string' && v !== '' && v !== '0' && v !== 'false'); }
  function toInt(v) { var n = parseInt(String(v == null ? '' : v).replace(',', '.'), 10); return isNaN(n) ? 0 : n; }

  /** Rozwiazuje @{alias.pole} i @alias.pole (odczyt z innych widgetow). */
  function expandCross(text) {
    var refs = [];
    String(text).replace(/@\{([^}]+)\}|@([A-Za-z0-9_]+)\.([A-Za-z0-9_:-]+)/g, function (m, braced, a, k) {
      var alias = a, key = k;
      if (braced) {
        var i = braced.indexOf('.');
        if (i < 0) return m;
        alias = braced.slice(0, i); key = braced.slice(i + 1);
      }
      refs.push({ raw: m, alias: alias, key: key });
      return m;
    });
    if (!refs.length) return Promise.resolve(String(text));
    return Promise.all(refs.map(function (r) { return request('read', { alias: r.alias, key: r.key }); })).then(function (vals) {
      var out = String(text);
      refs.forEach(function (r, i) {
        var v = vals[i];
        out = out.split(r.raw).join(v === true ? 'true' : (v == null ? '' : String(v)));
      });
      return out;
    });
  }

  /** Zamienia @pole na wartosci z tego widgetu (tak jak w kartach mode_1). */
  function expandOwn(text, forFormula) {
    var modifier = 0;
    var s = String(text).replace(/\+@(\w+)\?@(\w+)/g, function (_, valField, condField) {
      if (truthy(data[condField])) modifier += toInt(data[valField]);
      return '';
    });
    s = s.replace(/@(\w+)/g, function (_, name) {
      var raw = data[name];
      if (!forFormula) return raw === true || raw === false || raw == null ? '' : String(raw);
      var str = String(raw == null ? '' : raw).trim();
      if (isDice(str)) return '+' + str;
      modifier += toInt(str);
      return '';
    });
    return { text: s, modifier: modifier };
  }

  /** +@alias.wartość?@alias.warunek — zanim zwykłe @alias.pole zje oba odwołania. */
  function expandCrossCond(text) {
    var src = String(text);
    var re = /\+@\{([^.}]+)\.([A-Za-z0-9_:-]+)\}\?@\{([^.}]+)\.([A-Za-z0-9_:-]+)\}|\+@([A-Za-z0-9_]+)\.([A-Za-z0-9_:-]+)\?@([A-Za-z0-9_]+)\.([A-Za-z0-9_:-]+)/g;
    var refs = [];
    var m;
    while ((m = re.exec(src))) {
      if (m[1]) refs.push({ raw: m[0], valA: m[1], valK: m[2], condA: m[3], condK: m[4] });
      else refs.push({ raw: m[0], valA: m[5], valK: m[6], condA: m[7], condK: m[8] });
    }
    if (!refs.length) return Promise.resolve(src);
    return Promise.all(refs.map(function (r) {
      return Promise.all([
        request('read', { alias: r.valA, key: r.valK }),
        request('read', { alias: r.condA, key: r.condK })
      ]).then(function (pair) {
        var add = truthy(pair[1]) ? toInt(pair[0]) : 0;
        return { raw: r.raw, repl: add ? ((add > 0 ? '+' : '') + String(add)) : '' };
      });
    })).then(function (rows) {
      var out = src;
      rows.forEach(function (r) { out = out.split(r.raw).join(r.repl); });
      return out;
    });
  }

  function buildFormula(raw) {
    var compact = String(raw).replace(/\s+/g, '');
    return expandCrossCond(compact).then(expandCross).then(function (text) {
      var own = expandOwn(text, true);
      var tokens = own.text.replace(/\s+/g, '').match(/[+-]?\d*d\d+/gi) || [];
      var rest = own.text.replace(/\s+/g, '').replace(/[+-]?\d*d\d+/gi, '');
      var modifier = own.modifier;
      (rest.match(/[+-]?\d+/g) || []).forEach(function (n) { modifier += parseInt(n, 10); });
      var out = tokens.map(function (t, i) { return i === 0 ? t.replace(/^\+/, '') : (/^[+-]/.test(t) ? t : '+' + t); }).join('');
      if (modifier) out += (modifier > 0 ? '+' : '') + modifier;
      return out;
    });
  }

  function expandText(raw) {
    return expandCross(raw).then(function (t) { return expandOwn(t, false).text.trim(); });
  }

  // ------------------------------------------------------------ API publiczne

  var drag = {
    /**
     * Zaczyna przeciaganie elementu do innego widgetu.
     * opts: { kind, payload, ghost } - ghost to sciezka assetu albo tekst/emoji.
     * onCommit: wywolane, gdy cel przyjal element; zapisy VTT.state.* ida do jednej transakcji z celem.
     */
    start: function (opts, onCommit, onCancel) {
      var id = 'd' + (++seq);
      dragSessions[id] = { onCommit: onCommit, onCancel: onCancel };
      post({ t: 'drag.start', dragId: id, kind: opts.kind, payload: opts.payload, ghost: opts.ghost || '', x: opts.x, y: opts.y, w: opts.w });
      var move = function (e) { post({ t: 'drag.move', dragId: id, x: e.clientX, y: e.clientY }); };
      var up = function (e) {
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        post({ t: 'drag.up', dragId: id, x: e.clientX, y: e.clientY, cancel: e.type === 'pointercancel' });
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      return id;
    }
  };

  var drop = {
    /** handler(payload, info) -> false odrzuca. info: { from, x, y } w pikselach ramki. Zapisy VTT.state.* ida do transakcji. */
    on: function (kind, handler) { dropHandlers[kind] = handler; },
    /** fn(payload|null, info). info.active === false konczy podglad. x,y w pikselach ramki. */
    hover: function (kind, handler) { hoverHandlers[kind] = handler; }
  };

  function cleanTool(raw) {
    if (!raw || typeof raw !== 'object' || !TOOL_IDS[raw.id]) return null;
    var next = { id: raw.id };
    if (raw.id === 'place-element' || raw.id === 'place-token') {
      var asset = raw.asset;
      var src = asset && typeof asset.src === 'string' ? asset.src : '';
      if (!src || src.length > 400 || src.indexOf('..') !== -1 || /[\u0000-\u001f\\]/.test(src)) return null;
      next.asset = {
        src: src,
        name: asset && typeof asset.name === 'string' ? asset.name.slice(0, 120) : ''
      };
    }
    return next;
  }

  function toolSame(a, b) {
    if (!a || !b || a.id !== b.id) return false;
    var asrc = a.asset ? a.asset.src : '';
    var bsrc = b.asset ? b.asset.src : '';
    var an = a.asset ? a.asset.name : '';
    var bn = b.asset ? b.asset.name : '';
    return asrc === bsrc && an === bn;
  }

  function applyTool(next) {
    var value = next || null;
    // Powtórne set() tego samego narzędzia nie zdejmuje ownera dopisanego przez host.
    if (value && !value.owner && toolCache && toolCache.owner && toolSame(toolCache, value)) return;
    if (same(toolCache, value)) return;
    toolCache = value ? clone(value) : null;
    fire(toolCbs, clone(toolCache));
  }

  var toolApi = {
    /** Bieżące narzędzie tego klienta albo null. Nie jest zapisane na serwerze. */
    get: function () { return clone(toolCache); },
    /** { id, asset? }. id: place-element, place-token, erase-token, erase-element, edit-element, ping. */
    set: function (obj) {
      var next = cleanTool(obj);
      if (!next) return false;
      applyTool(next);
      post({ t: 'tool.set', tool: next });
      return true;
    },
    clear: function () {
      applyTool(null);
      post({ t: 'tool.clear' });
    },
    onChange: function (fn) {
      toolCbs.push(fn);
      return function () { toolCbs = toolCbs.filter(function (f) { return f !== fn; }); };
    }
  };

  var VTT = {
    version: 1,
    me: cfg.me,
    widget: cfg.widget,
    manifest: cfg.manifest,
    ready: function (fn) { if (ready) fn(); else readyCbs.push(fn); },
    state: state,
    get canEdit() { return canEdit; },
    onPermission: function (fn) { permCbs.push(fn); },
    roll: function (formula, opts) {
      opts = opts || {};
      return Promise.all([buildFormula(formula), opts.label ? expandText(opts.label) : Promise.resolve('')]).then(function (r) {
        if (!r[0]) return Promise.reject(new Error('Pusta formula'));
        return request('roll', { formula: r[0], label: r[1], check: opts.check, target: opts.target, name: opts.name || '' });
      });
    },
    rollL5r: function (body) {
      body = body || {};
      return request('roll', { type: 'l5r', name: body.name || '', label: body.label || '', dice: body.dice || [], totals: body.totals || {} });
    },
    rollFate: function (body) {
      body = body || {};
      var count = parseInt(body.count, 10);
      if (!count || count < 1) count = 4;
      if (count > 10) count = 10;
      var modifier = parseInt(body.modifier, 10);
      if (isNaN(modifier)) modifier = 0;
      return request('roll', { type: 'fate', name: body.name || '', count: count, modifier: modifier });
    },
    expand: expandText,
    lang: 'en',
    imageBase: '',
    rolls: {
      list: function () { return clone(rollsCache); },
      onChange: function (fn) { rollCbs.push(fn); return function () { rollCbs = rollCbs.filter(function (f) { return f !== fn; }); }; },
      clear: function () { return request('rolls.clear', {}); }
    },
    chat: {
      list: function () { return clone(chatCache); },
      more: function () { return chatMore; },
      onMessage: function (fn) { chatCbs.push(fn); return function () { chatCbs = chatCbs.filter(function (f) { return f !== fn; }); }; },
      send: function (body) {
        body = body || {};
        return request('chat.send', { text: body.text || '', to: body.to || '', toName: body.toName || '' });
      },
      loadOlder: function () { return request('chat.older', {}); },
      clear: function () { return request('chat.clear', {}); }
    },
    players: {
      list: function () { return clone(playersCache); },
      onChange: function (fn) { playerCbs.push(fn); return function () { playerCbs = playerCbs.filter(function (f) { return f !== fn; }); }; }
    },
    banner: {
      get: function () { return clone(bannerCache); },
      show: function (opts) { return request('banner.set', { banner: opts || {} }); },
      clear: function () { return request('banner.set', { banner: null }); },
      onChange: function (fn) { bannerCbs.push(fn); return function () { bannerCbs = bannerCbs.filter(function (f) { return f !== fn; }); }; }
    },
    assets: {
      url: function (path) { return cfg.assetBase + encodeURIComponent(path).replace(/%2F/g, '/'); },
      read: function (path, as) { return request('assets.read', { path: path, as: as || 'text' }); },
      pick: function (opts) { return request('assets.pick', { types: (opts && opts.types) || [] }); },
      list: function () { return request('assets.list', {}); },
      upload: function (path, data, type) { return request('assets.upload', { path: path, data: data, type: type || 'application/octet-stream' }); },
      remove: function (path) { return request('assets.remove', { path: path }); }
    },
    download: function (name, data, type) { return request('download', { name: name, data: data, type: type || 'application/octet-stream' }); },
    read: function (alias, key) { return request('read', { alias: alias, key: key }); },
    watch: function (alias, key, fn) {
      var id = 'k' + (++seq);
      watchCbs[id] = fn;
      request('watch', { watchId: id, alias: alias, key: key });
      return function () { delete watchCbs[id]; post({ t: 'unwatch', watchId: id }); };
    },
    widgets: function () { return request('widgets', {}); },
    onWidgets: function (fn) { widgetListCbs.push(fn); return function () { widgetListCbs = widgetListCbs.filter(function (f) { return f !== fn; }); }; },
    emit: function (topic, payload, opts) { post({ t: 'emit', topic: topic, data: payload, to: opts && opts.to }); },
    /** Podnosi ten widget na wierzch. Jeśli był zminimalizowany, wraca na pulpit. */
    focus: function () { post({ t: 'focus' }); },
    /**
     * Skróty tego widgetu na tym komputerze. Host łapie klawisz także, gdy fokus jest
     * w innej ramce albo ten widget jest zminimalizowany. Nie odpala się w polu tekstowym.
     * bindings: [{ id, code, alt, ctrl, shift, meta }], code = KeyboardEvent.code, maks. 40.
     */
    hotkeys: {
      set: function (list) {
        var clean = [];
        (Array.isArray(list) ? list : []).slice(0, 40).forEach(function (b) {
          if (!b || typeof b.id !== 'string' || typeof b.code !== 'string') return;
          if (!/^[A-Za-z0-9_-]{1,40}$/.test(b.id) || !/^[A-Za-z0-9]{1,32}$/.test(b.code)) return;
          clean.push({
            id: b.id,
            code: b.code,
            alt: !!b.alt,
            ctrl: !!b.ctrl,
            shift: !!b.shift,
            meta: !!b.meta
          });
        });
        post({ t: 'hotkeys', bindings: clean });
      },
      onFire: function (fn) {
        hotkeyCbs.push(fn);
        return function () { hotkeyCbs = hotkeyCbs.filter(function (f) { return f !== fn; }); };
      },
      /** Na czas łapania nowego skrótu. Host sam puszcza po 8 s. */
      suspend: function (on) { post({ t: 'hotkeys-suspend', on: !!on }); }
    },
    on: function (topic, fn) {
      (eventCbs[topic] = eventCbs[topic] || []).push(fn);
      return function () { eventCbs[topic] = (eventCbs[topic] || []).filter(function (f) { return f !== fn; }); };
    },
    drag: drag,
    drop: drop,
    tool: toolApi
  };

  // ------------------------------------------------------------ wiadomosci od hosta

  window.addEventListener('message', function (e) {
    if (e.source !== parent) return;
    var m = e.data;
    if (!m || m[MARK] !== 1) return;

    switch (m.t) {
      case 'init':
        cfg = m.cfg;
        VTT.me = cfg.me;
        VTT.widget = cfg.widget;
        VTT.manifest = cfg.manifest;
        VTT.lang = cfg.lang || 'en';
        VTT.imageBase = cfg.imageBase || '';
        data = clone(m.data) || {};
        canEdit = !!m.canEdit;
        rollsCache = m.rolls || [];
        chatCache = m.chat || [];
        chatMore = !!m.chatMore;
        playersCache = m.players || [];
        bannerCache = m.banner || null;
        widgetsCache = m.widgets || [];
        toolCache = m.tool ? clone(m.tool) : null;
        ready = true;
        readyCbs.splice(0).forEach(function (fn) { try { fn(); } catch (err) { console.error(err); } });
        break;
      case 'state':
        VTT.widget = m.widget || VTT.widget;
        if (m.canEdit !== canEdit) { canEdit = !!m.canEdit; fire(permCbs, canEdit); }
        applyRemote(m.data || {});
        break;
      case 'meta':
        if (m.me) {
          cfg.me = m.me;
          VTT.me = cfg.me;
        }
        if (!same(playersCache, m.players || [])) {
          playersCache = m.players || [];
          fire(playerCbs, clone(playersCache));
        }
        if (!same(bannerCache, m.banner || null)) {
          bannerCache = m.banner || null;
          fire(bannerCbs, clone(bannerCache));
        }
        break;
      case 'widgets.changed':
        if (!same(widgetsCache, m.widgets || [])) {
          widgetsCache = m.widgets || [];
          fire(widgetListCbs, clone(widgetsCache));
        }
        break;
      case 'rolls':
        rollsCache = m.rolls || [];
        fire(rollCbs, rollsCache);
        break;
      case 'chat':
        chatCache = m.messages || [];
        chatMore = !!m.more;
        fire(chatCbs, clone(chatCache));
        break;
      case 'reply':
        if (pending[m.id]) {
          var p = pending[m.id];
          delete pending[m.id];
          if (m.error) p.reject(new Error(m.error)); else p.resolve(m.value);
        }
        break;
      case 'watch.value':
        if (watchCbs[m.watchId]) { try { watchCbs[m.watchId](m.value); } catch (err) { console.error(err); } }
        break;
      case 'event':
        (eventCbs[m.topic] || []).concat(eventCbs['*'] || []).forEach(function (fn) {
          try { fn(m.data, { topic: m.topic, id: m.eventId }); } catch (err) { console.error(err); }
        });
        break;
      case 'tool':
        applyTool(m.tool || null);
        break;
      case 'drag.hover':
        var hoverFn = hoverHandlers[m.kind];
        if (hoverFn) {
          try { hoverFn(m.active ? clone(m.payload) : null, { x: m.x, y: m.y, active: !!m.active }); }
          catch (err) { console.error(err); }
        }
        break;
      case 'drop':
        var handler = dropHandlers[m.kind];
        if (!handler) { post({ t: 'drop.result', reqId: m.reqId, ok: false }); break; }
        runInTxn(function () { return handler(clone(m.payload), { from: m.from, x: m.x, y: m.y }); }).then(function (r) {
          post({ t: 'drop.result', reqId: m.reqId, ok: r.ok, patch: r.patch });
        });
        break;
      case 'drag.commit':
        var sess = dragSessions[m.dragId];
        delete dragSessions[m.dragId];
        if (!sess || !sess.onCommit) { post({ t: 'commit.result', reqId: m.reqId, ok: true, patch: null }); break; }
        runInTxn(function () { return sess.onCommit(); }).then(function (r) {
          post({ t: 'commit.result', reqId: m.reqId, ok: r.ok, patch: r.patch });
        });
        break;
      case 'drag.cancel':
        var s2 = dragSessions[m.dragId];
        delete dragSessions[m.dragId];
        if (s2 && s2.onCancel) { try { s2.onCancel(); } catch (err) { console.error(err); } }
        break;
      case 'hotkey':
        hotkeyCbs.slice().forEach(function (fn) {
          try { fn(m.id); } catch (err) { console.error(err); }
        });
        break;
    }
  });

  window.VTT = VTT;

  function isTypingEl(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }
  // Klawisz w ramce nie dociera do pulpitu (sandbox bez allow-same-origin).
  // Host składa z tego skróty, także gdy ta ramka jest zminimalizowana albo fokus jest gdzie indziej.
  function forwardKey(e, down) {
    if (!e.code || e.code === 'Escape') return;
    post({
      t: 'hotkey-event',
      down: down,
      code: e.code,
      alt: !!e.altKey,
      ctrl: !!e.ctrlKey,
      shift: !!e.shiftKey,
      meta: !!e.metaKey,
      repeat: !!e.repeat,
      typing: isTypingEl(e.target)
    });
  }
  // Escape w ramce nie dociera do okna stołu. Host zeruje wspólne narzędzie.
  // Widget może połknąć pierwszy Escape (preventDefault w capture), np. żeby zamknąć podtryb.
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !e.repeat && !e.defaultPrevented) {
      if (toolCache) applyTool(null);
      post({ t: 'key', key: 'Escape' });
      return;
    }
    forwardKey(e, true);
  }, true);
  window.addEventListener('keyup', function (e) { forwardKey(e, false); }, true);

  // Srodkowy przycisk myszy przesuwa plansze. Zdarzenie pada w ramce, wiec host dostaje je stad.
  window.addEventListener('mousedown', function (e) {
    if (e.button === 1) e.preventDefault();
  }, true);
  window.addEventListener('pointerdown', function (e) {
    if (e.button !== 1) return;
    e.preventDefault();
    document.documentElement.style.cursor = 'grabbing';
    // screenX/screenY: stałe względem ekranu, więc nie zmieniają się, gdy plansza jedzie pod ramką.
    var lastX = e.screenX;
    var lastY = e.screenY;
    post({ t: 'pan', phase: 'start', x: lastX, y: lastY });
    var move = function (ev) {
      if (!(ev.buttons & 4)) { up(); return; }
      if (ev.screenX === lastX && ev.screenY === lastY) return;
      lastX = ev.screenX;
      lastY = ev.screenY;
      post({ t: 'pan', phase: 'move', x: lastX, y: lastY });
    };
    var up = function () {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.documentElement.style.cursor = '';
      post({ t: 'pan', phase: 'end' });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });

  post({ t: 'ready' });
  // srcdoc potrafi wysłać 'ready' zanim host zdąży podpiąć okno. Powtarzaj, aż przyjdzie init.
  var hello = setInterval(function () {
    if (ready) { clearInterval(hello); return; }
    post({ t: 'ready' });
  }, 150);
})();
