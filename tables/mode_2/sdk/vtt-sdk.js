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

  var cfg = { me: { role: 'player', name: '' }, widget: {}, manifest: {}, assetBase: '' };
  var data = {};
  var canEdit = false;
  var rollsCache = [];

  var changeCbs = [];
  var permCbs = [];
  var rollCbs = [];
  var eventCbs = {};
  var watchCbs = {};
  var dropHandlers = {};
  var dragSessions = {};
  var txn = null;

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

  function buildFormula(raw) {
    return expandCross(raw).then(function (text) {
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
    /** handler(payload, info) -> false odrzuca. Zapisy VTT.state.* w handlerze ida do transakcji. */
    on: function (kind, handler) { dropHandlers[kind] = handler; }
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
        return request('roll', { formula: r[0], label: r[1], check: opts.check, target: opts.target });
      });
    },
    expand: expandText,
    rolls: {
      list: function () { return clone(rollsCache); },
      onChange: function (fn) { rollCbs.push(fn); }
    },
    assets: {
      url: function (path) { return cfg.assetBase + encodeURIComponent(path).replace(/%2F/g, '/'); },
      read: function (path, as) { return request('assets.read', { path: path, as: as || 'text' }); },
      pick: function (opts) { return request('assets.pick', { types: (opts && opts.types) || [] }); },
      list: function () { return request('assets.list', {}); }
    },
    read: function (alias, key) { return request('read', { alias: alias, key: key }); },
    watch: function (alias, key, fn) {
      var id = 'k' + (++seq);
      watchCbs[id] = fn;
      request('watch', { watchId: id, alias: alias, key: key });
      return function () { delete watchCbs[id]; post({ t: 'unwatch', watchId: id }); };
    },
    widgets: function () { return request('widgets', {}); },
    emit: function (topic, payload, opts) { post({ t: 'emit', topic: topic, data: payload, to: opts && opts.to }); },
    on: function (topic, fn) { (eventCbs[topic] = eventCbs[topic] || []).push(fn); },
    drag: drag,
    drop: drop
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
        data = clone(m.data) || {};
        canEdit = !!m.canEdit;
        rollsCache = m.rolls || [];
        ready = true;
        readyCbs.splice(0).forEach(function (fn) { try { fn(); } catch (err) { console.error(err); } });
        break;
      case 'state':
        VTT.widget = m.widget || VTT.widget;
        if (m.canEdit !== canEdit) { canEdit = !!m.canEdit; fire(permCbs, canEdit); }
        applyRemote(m.data || {});
        break;
      case 'rolls':
        rollsCache = m.rolls || [];
        fire(rollCbs, rollsCache);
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
      case 'drop':
        var handler = dropHandlers[m.kind];
        if (!handler) { post({ t: 'drop.result', reqId: m.reqId, ok: false }); break; }
        runInTxn(function () { return handler(clone(m.payload), { from: m.from }); }).then(function (r) {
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
    }
  });

  window.VTT = VTT;
  post({ t: 'ready' });
})();
