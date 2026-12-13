/** Czyste funkcje ukladu siatki. Widget: { id, grid: { c, r, w, h } }, wiersze i kolumny liczone od 1.
 *  Kratka ma 16×16 px, bez odstępu. Od 1024 px kolumn jest tyle, ile wejdzie.
 *  Poniżej 1024 kolumn jest tyle, co przy 1024 (64), a plansza przewija się w bok.
 */

export function overlaps(a, b) {
  return a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h
}

export function sameGrid(a, b) {
  return !!a && !!b && a.c === b.c && a.r === b.r && a.w === b.w && a.h === b.h
}

export function inBounds(g, cols, rows) {
  return g.c >= 1 && g.r >= 1 && g.w >= 1 && g.h >= 1 && g.c + g.w - 1 <= cols && g.r + g.h - 1 <= rows
}

function fitsHorizontally(g, cols) {
  return g.c >= 1 && g.w >= 1 && g.c + g.w - 1 <= cols
}

function blockedBy(grids, id, cand) {
  return Object.keys(grids).some((oid) => oid !== id && overlaps(grids[oid], cand))
}

/**
 * Stawia widget `id` w miejscu `grid`. Sąsiada spycha w wolne miejsce: najpierw w prawo,
 * a gdy tam nie wchodzi, w dół. Brak wierszy dokłada je (do GRID_MAX_ROWS).
 * Zwraca { ok, grids, rows }.
 */
export function placeWithPush(items, id, grid, cols, rows) {
  const grids = {}
  items.forEach((it) => { grids[it.id] = { ...it.grid } })
  let rowLimit = Math.max(rows, 1)
  if (!fitsHorizontally(grid, cols) || grid.r < 1 || grid.h < 1) return { ok: false, grids, rows: rowLimit }
  if (grid.r + grid.h - 1 > GRID_MAX_ROWS) return { ok: false, grids, rows: rowLimit }
  rowLimit = Math.max(rowLimit, grid.r + grid.h - 1)
  grids[id] = { ...grid }

  const order = items.map((it) => it.id)
  const queue = [id]
  let guard = 0
  while (queue.length) {
    if (++guard > 2000) return { ok: false, grids, rows: rowLimit }
    const cur = queue.shift()
    const g = grids[cur]
    const hits = order
      .filter((o) => o !== cur && o !== id && overlaps(grids[o], g))
      .sort((a, b) => grids[a].r - grids[b].r || grids[a].c - grids[b].c)
    for (const o of hits) {
      if (!overlaps(grids[o], g)) continue
      const ow = grids[o]
      const right = { ...ow, c: g.c + g.w }
      if (fitsHorizontally(right, cols) && !blockedBy(grids, o, right)) {
        grids[o] = right
        queue.push(o)
        continue
      }
      const below = { ...ow, r: Math.max(g.r + g.h, ow.r) }
      if (overlaps(below, grids[id])) below.r = grids[id].r + grids[id].h
      const bottom = below.r + below.h - 1
      if (bottom > GRID_MAX_ROWS) return { ok: false, grids, rows: rowLimit }
      grids[o] = below
      if (bottom > rowLimit) rowLimit = bottom
      queue.push(o)
    }
  }
  return { ok: true, grids, rows: rowLimit }
}

export const CELL = 16
export const GRID_GAP = 0
export const GRID_PAD = 0
/** Od tej szerokości pulpitu kolumny wypełniają okno. Poniżej zostaje układ jak przy 1024 px. */
export const GRID_BREAK = 1024
export const LOCKED_COLS = 64
export const GRID_MAX_COLS = 256
export const GRID_MAX_ROWS = 400
export const MIN_W = 8
export const MIN_H = 6
export const LAYOUT_V = 2

const OLD_CELL = 112
const OLD_GAP = 12
const OLD_STEP = OLD_CELL + OLD_GAP

/** Ile kolumn ma plansza przy danej szerokości pulpitu. */
export function boardCols(viewWidth) {
  const width = Math.max(0, Number(viewWidth) || 0)
  if (width >= GRID_BREAK) {
    return Math.max(LOCKED_COLS, Math.min(GRID_MAX_COLS, Math.floor(width / CELL)))
  }
  return LOCKED_COLS
}

/** Stara kratka (112 px + 12 px odstępu) w nowych komórkach 16 px, żeby piksele zostały te same. */
export function scaleSpan(n) {
  const v = Math.max(0, Math.round(Number(n) || 0))
  if (v <= 0) return 0
  return Math.max(1, Math.round((v * OLD_CELL + (v - 1) * OLD_GAP) / CELL))
}

export function scaleGrid(g) {
  const src = g || {}
  const w = Math.max(MIN_W, Math.min(GRID_MAX_COLS, scaleSpan(src.w || 1)))
  const h = Math.max(MIN_H, Math.min(GRID_MAX_ROWS, scaleSpan(src.h || 1)))
  let c = 1 + Math.round((Math.max(1, src.c || 1) - 1) * OLD_STEP / CELL)
  let r = 1 + Math.round((Math.max(1, src.r || 1) - 1) * OLD_STEP / CELL)
  if (c + w - 1 > GRID_MAX_COLS) c = Math.max(1, GRID_MAX_COLS - w + 1)
  if (r + h - 1 > GRID_MAX_ROWS) r = Math.max(1, GRID_MAX_ROWS - h + 1)
  return { c, r, w, h }
}

export function cellSize() {
  return CELL
}

export function boardSize(cols, rows) {
  return {
    width: Math.max(1, cols) * CELL,
    height: Math.max(1, rows) * CELL,
  }
}

export function gridRect(g) {
  return {
    left: (g.c - 1) * CELL,
    top: (g.r - 1) * CELL,
    width: g.w * CELL,
    height: g.h * CELL,
  }
}

export function pixelsFromGrid(g) {
  const rect = gridRect(g)
  return { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
}

/** Piksele wolnego układu z powrotem na kratki, przycięte do szerokości planszy. */
export function gridFromPixels(box, cols) {
  const limit = Math.max(MIN_W, Math.min(GRID_MAX_COLS, cols || LOCKED_COLS))
  const w = Math.max(MIN_W, Math.min(limit, Math.round((box.w || CELL) / CELL)))
  const h = Math.max(MIN_H, Math.min(GRID_MAX_ROWS, Math.round((box.h || CELL) / CELL)))
  let c = Math.max(1, Math.round((box.x || 0) / CELL) + 1)
  let r = Math.max(1, Math.round((box.y || 0) / CELL) + 1)
  if (c + w - 1 > limit) c = Math.max(1, limit - w + 1)
  if (r + h - 1 > GRID_MAX_ROWS) r = Math.max(1, GRID_MAX_ROWS - h + 1)
  return { c, r, w, h }
}

/** Pozycja gracza: kolumny w szerokości jego pulpitu, wiersze do GRID_MAX_ROWS. */
export function validLocal(g, cols) {
  return !!g && g.c >= 1 && g.r >= 1 && g.w >= MIN_W && g.h >= MIN_H
    && g.c + g.w - 1 <= cols && g.r + g.h - 1 <= GRID_MAX_ROWS
}

/**
 * Pierwsza wolna kratka od lewej, wiersz po wierszu, w szerokości `cols`. Wiersze dokładają się same.
 * `taken` to lista zajętych prostokątów { c, r, w, h }.
 */
export function findFreeSpot(taken, w, h, cols) {
  const width = Math.max(MIN_W, Math.min(w, cols))
  const height = Math.max(MIN_H, Math.min(h, GRID_MAX_ROWS))
  for (let r = 1; r + height - 1 <= GRID_MAX_ROWS; r++) {
    for (let c = 1; c + width - 1 <= cols; c++) {
      const cand = { c, r, w: width, h: height }
      if (!taken.some((g) => overlaps(g, cand))) return cand
    }
  }
  const bottom = taken.reduce((m, g) => Math.max(m, g.r + g.h - 1), 0)
  return { c: 1, r: Math.max(1, Math.min(bottom + 1, GRID_MAX_ROWS - height + 1)), w: width, h: height }
}

/**
 * Widgety, które wystają poza `cols`, lądują pod resztą. Te, które się mieszczą, zostają.
 * Zwraca { grids, rows }.
 */
export function pushDown(items, cols) {
  const width = Math.max(MIN_W, Math.min(GRID_MAX_COLS, cols || LOCKED_COLS))
  const grids = {}
  const overflow = []
  let bottom = 0
  ;(items || []).forEach((it) => {
    if (!it || !it.id || !it.grid) return
    const w = Math.max(MIN_W, Math.min(width, it.grid.w || MIN_W))
    const h = Math.max(MIN_H, Math.min(GRID_MAX_ROWS, it.grid.h || MIN_H))
    const g = { c: it.grid.c || 1, r: it.grid.r || 1, w, h }
    if (g.c >= 1 && g.c + g.w - 1 <= width && g.r >= 1 && g.r + g.h - 1 <= GRID_MAX_ROWS) {
      grids[it.id] = g
      bottom = Math.max(bottom, g.r + g.h - 1)
    } else {
      overflow.push({ id: it.id, w, h, r: g.r, c: g.c })
    }
  })
  overflow.sort((a, b) => a.r - b.r || a.c - b.c || (a.id < b.id ? -1 : 1))
  overflow.forEach((it) => {
    const spot = { c: 1, r: bottom + 1, w: it.w, h: it.h }
    if (spot.r + spot.h - 1 > GRID_MAX_ROWS) {
      spot.r = Math.max(1, GRID_MAX_ROWS - spot.h + 1)
    }
    grids[it.id] = spot
    bottom = Math.max(bottom, spot.r + spot.h - 1)
  })
  return { grids, rows: Math.max(1, Math.min(GRID_MAX_ROWS, bottom)) }
}

export function contentRows(map) {
  let rows = 1
  Object.values(map || {}).forEach((g) => {
    if (g) rows = Math.max(rows, g.r + g.h - 1)
  })
  return Math.min(GRID_MAX_ROWS, rows)
}

/**
 * Układ gracza. Zapisane `saved[id].grid` zostaje, gdy mieści się w szerokości.
 * Reszta dostaje pierwsze wolne miejsce. Rozmiar bierze z `w.grid`.
 */
export function resolveLocalGrids(widgets, saved, cols) {
  const grids = {}
  const fresh = {}
  const taken = []
  const missing = []
  widgets.forEach((w) => {
    const o = saved && saved[w.id]
    if (o && validLocal(o.grid, cols)) {
      grids[w.id] = o.grid
      taken.push(o.grid)
    } else {
      missing.push(w)
    }
  })
  missing.forEach((w) => {
    const spot = findFreeSpot(taken, w.grid.w, w.grid.h, cols)
    grids[w.id] = spot
    fresh[w.id] = spot
    taken.push(spot)
  })
  return { grids, fresh }
}

/**
 * Jednorazowe sprzątanie. Widoczne kafelki idą od lewego górnego rogu, rząd przy rzędzie.
 * Zminimalizowane pakuje się tak samo, ale dopiero pod widocznymi.
 */
export function tidy(items, hiddenIds, cols) {
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds || [])
  const width = Math.max(1, Math.min(GRID_MAX_COLS, cols || 1))
  const list = (items || []).filter((it) => it && it.id && it.grid)
  const visible = list.filter((it) => !hidden.has(it.id)).sort(byPos)
  const parked = list.filter((it) => hidden.has(it.id)).sort(byPos)
  const top = packBand(visible, width, 1)
  const minStart = top.bottom > 0 ? top.bottom + 1 : 1
  const rest = packBand(parked, width, minStart)
  const grids = {}
  top.placed.forEach((p) => { grids[p.id] = p.grid })
  rest.placed.forEach((p) => { grids[p.id] = p.grid })
  return { grids, rows: Math.min(GRID_MAX_ROWS, Math.max(top.bottom, rest.bottom, 1)) }
}

const TIDY_GROW = 2

function byPos(a, b) {
  return a.grid.r - b.grid.r || a.grid.c - b.grid.c || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

function packBand(list, cols, startRow) {
  const queue = list.map((it) => {
    const w = Math.max(MIN_W, Math.min(cols, it.grid.w || MIN_W))
    const h = Math.max(MIN_H, Math.min(GRID_MAX_ROWS, it.grid.h || MIN_H))
    return { id: it.id, baseW: w, w, h }
  })
  const rows = []
  while (queue.length) {
    const row = []
    let used = 0
    let i = 0
    while (i < queue.length) {
      const item = queue[i]
      if (used > 0 && used + item.w > cols) {
        let fitAt = -1
        for (let j = i + 1; j < queue.length; j++) {
          if (used + queue[j].w <= cols) { fitAt = j; break }
        }
        if (fitAt >= 0) {
          const picked = queue.splice(fitAt, 1)[0]
          row.push(picked)
          used += picked.w
          continue
        }
        break
      }
      row.push(queue.splice(i, 1)[0])
      used += row[row.length - 1].w
    }
    if (!row.length) {
      const forced = queue.shift()
      forced.w = Math.min(forced.w, cols)
      row.push(forced)
      used = forced.w
    }
    const leftover = cols - used
    if (leftover >= 1 && leftover <= TIDY_GROW) {
      const last = row[row.length - 1]
      if (last.w + leftover <= last.baseW + TIDY_GROW) last.w += leftover
    }
    const maxH = row.reduce((m, it) => Math.max(m, it.h), 1)
    row.forEach((it) => {
      const need = maxH - it.h
      if (need > 0) it.h += Math.min(TIDY_GROW, need)
    })
    rows.push(row)
  }

  const placed = []
  const taken = []
  let r = Math.max(1, startRow)
  rows.forEach((row) => {
    const rowH = row.reduce((m, it) => Math.max(m, it.h), 1)
    if (r + rowH - 1 > GRID_MAX_ROWS) {
      row.forEach((it) => {
        const spot = findFreeSpot(taken, it.w, it.h, cols)
        placed.push({ id: it.id, grid: spot })
        taken.push(spot)
      })
      return
    }
    let c = 1
    row.forEach((it) => {
      const grid = { c, r, w: it.w, h: it.h }
      placed.push({ id: it.id, grid })
      taken.push(grid)
      c += it.w
    })
    r += rowH
  })
  const bottom = placed.reduce((m, p) => Math.max(m, p.grid.r + p.grid.h - 1), 0)
  return { placed, bottom }
}

/** Dosuwa widoczne widgety do początku siatki, zachowując rozmiar. Zwraca mapę id -> grid. */
export function compact(items, hiddenIds, cols) {
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds)
  const visible = items
    .filter((it) => !hidden.has(it.id))
    .slice()
    .sort((a, b) => a.grid.r - b.grid.r || a.grid.c - b.grid.c)
  const grids = {}
  let c = 1
  let r = 1
  let rowH = 0
  visible.forEach((it) => {
    const w = Math.max(MIN_W, Math.min(cols, it.grid.w))
    const h = Math.max(MIN_H, it.grid.h)
    if (c > 1 && c + w - 1 > cols) {
      r += rowH
      c = 1
      rowH = 0
    }
    grids[it.id] = { c, r, w, h }
    rowH = Math.max(rowH, h)
    c += w
  })
  items.forEach((it) => {
    if (!grids[it.id]) grids[it.id] = { ...it.grid }
  })
  return grids
}

export function gridExtent(map, minCols, minRows) {
  let cols = minCols
  let rows = minRows
  Object.values(map).forEach((g) => {
    cols = Math.max(cols, g.c + g.w - 1)
    rows = Math.max(rows, g.r + g.h - 1)
  })
  return { cols: Math.min(GRID_MAX_COLS, cols), rows: Math.min(GRID_MAX_ROWS, rows) }
}

/** Zmienione widgety: [{ id, grid }] */
export function diffGrids(before, after) {
  const out = []
  Object.keys(after).forEach((id) => {
    if (before[id] && !sameGrid(before[id], after[id])) out.push({ id, grid: after[id] })
  })
  return out
}
