/** Czyste funkcje ukladu siatki. Widget: { id, grid: { c, r, w, h } }, wiersze i kolumny liczone od 1. */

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
 * a gdy tam nie wchodzi, w dół. Brak wierszy dokłada je (do GRID_MAX).
 * Zwraca { ok, grids, rows }.
 */
export function placeWithPush(items, id, grid, cols, rows) {
  const grids = {}
  items.forEach((it) => { grids[it.id] = { ...it.grid } })
  let rowLimit = Math.max(rows, 1)
  if (!fitsHorizontally(grid, cols) || grid.r < 1 || grid.h < 1) return { ok: false, grids, rows: rowLimit }
  if (grid.r + grid.h - 1 > GRID_MAX) return { ok: false, grids, rows: rowLimit }
  rowLimit = Math.max(rowLimit, grid.r + grid.h - 1)
  grids[id] = { ...grid }

  const order = items.map((it) => it.id)
  const queue = [id]
  let guard = 0
  while (queue.length) {
    if (++guard > 200) return { ok: false, grids, rows: rowLimit }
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
      if (bottom > GRID_MAX) return { ok: false, grids, rows: rowLimit }
      grids[o] = below
      if (bottom > rowLimit) rowLimit = bottom
      queue.push(o)
    }
  }
  return { ok: true, grids, rows: rowLimit }
}

/** Ile kolumn widać w oknie. Widoczne kratki są prawdziwe, da się na nie upuścić widget. */
export function paintedCols(viewWidth, cell, minCols) {
  const inner = Math.max(0, viewWidth - GRID_PAD * 2)
  const step = Math.max(1, cell + GRID_GAP)
  const painted = Math.max(1, Math.floor((inner + GRID_GAP) / step))
  return Math.min(GRID_MAX, Math.max(minCols, painted))
}

export const CELL_TARGET = 112
export const CELL_SLACK = 15
/** Na wąskim ekranie kratka nie spada do 97 px. Dwie kratki mają pomieścić rząd kości. */
export const CELL_NARROW = 168
export const GRID_GAP = 12
export const GRID_PAD = 12
export const GRID_MAX = 24
export const TABLET_MIN = 768

/**
 * Szeroki ekran: kratka 112 px ± 15, żeby dojść do krawędzi.
 * Wąski ekran: kratka zostaje duża (168 px), moduł na dwóch kratkach jest czytelny, plansza scrolluje się w bok.
 */
export function cellSize(viewWidth, cols) {
  const count = Math.max(1, cols)
  const inner = Math.max(0, viewWidth - GRID_PAD * 2)
  const exact = (inner - (count - 1) * GRID_GAP) / count
  const min = CELL_TARGET - CELL_SLACK
  const max = CELL_TARGET + CELL_SLACK
  if (exact >= min && exact <= max) return Math.round(exact)
  if (exact > max) return max
  return CELL_NARROW
}

export function boardSize(cols, rows, cell) {
  return {
    width: GRID_PAD * 2 + cols * cell + Math.max(0, cols - 1) * GRID_GAP,
    height: GRID_PAD * 2 + rows * cell + Math.max(0, rows - 1) * GRID_GAP,
  }
}

export function gridRect(g, cell) {
  return {
    left: GRID_PAD + (g.c - 1) * (cell + GRID_GAP),
    top: GRID_PAD + (g.r - 1) * (cell + GRID_GAP),
    width: g.w * cell + (g.w - 1) * GRID_GAP,
    height: g.h * cell + (g.h - 1) * GRID_GAP,
  }
}

/** Pozycja gracza: kolumny w szerokości stołu, wiersze do GRID_MAX (poniżej wspólnego `rows` wolno). */
export function validLocal(g, cols) {
  return !!g && g.c >= 1 && g.r >= 1 && g.w >= 1 && g.h >= 1 && g.c + g.w - 1 <= cols && g.r + g.h - 1 <= GRID_MAX
}

/**
 * Pierwsza wolna kratka od lewej, wiersz po wierszu, w szerokości `cols`. Wiersze dokładają się same (do GRID_MAX).
 * `taken` to lista zajętych prostokątów { c, r, w, h }. Gdy nic się nie mieści, ląduje pod wszystkim (reszta spycha).
 */
export function findFreeSpot(taken, w, h, cols) {
  const width = Math.max(1, Math.min(w, cols))
  const height = Math.max(1, Math.min(h, GRID_MAX))
  for (let r = 1; r + height - 1 <= GRID_MAX; r++) {
    for (let c = 1; c + width - 1 <= cols; c++) {
      const cand = { c, r, w: width, h: height }
      if (!taken.some((g) => overlaps(g, cand))) return cand
    }
  }
  const bottom = taken.reduce((m, g) => Math.max(m, g.r + g.h - 1), 0)
  return { c: 1, r: Math.max(1, Math.min(bottom + 1, GRID_MAX - height + 1)), w: width, h: height }
}

/**
 * Układ gracza. Współrzędne MG się nie liczą: zapisane `saved[id].grid` zostaje, reszta (nowe i właśnie pokazane
 * widgety) dostaje pierwsze wolne miejsce w stabilnej kolejności, rozmiar bierze z `w.grid`.
 * Zwraca { grids: wszystkie, fresh: tylko nowo ułożone }.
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
 * Jednorazowe sprzątanie. Widoczne kafelki idą od lewego górnego rogu, rząd przy rzędzie,
 * bez dziur między nimi. Moduł może urosnąć o co najwyżej 2 kratki (szerokość albo wysokość),
 * żeby domknąć szczelinę 1–2 kratek albo wyrównać rząd. Zminimalizowane pakuje się tak samo,
 * ale dopiero pod widocznymi, więc po wyjęciu z paska lądują na końcu.
 * Zwraca { grids, rows } — rows to dolna krawędź ułożenia (0, gdy pusto).
 */
export function tidy(items, hiddenIds, cols) {
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds || [])
  const width = Math.max(1, Math.min(GRID_MAX, cols || 1))
  const list = (items || []).filter((it) => it && it.id && it.grid)
  const visible = list.filter((it) => !hidden.has(it.id)).sort(byPos)
  const parked = list.filter((it) => hidden.has(it.id)).sort(byPos)
  const top = packBand(visible, width, 1)
  const minStart = top.bottom > 0 ? top.bottom + 1 : 1
  const rest = packBand(parked, width, minStart)
  const grids = {}
  top.placed.forEach((p) => { grids[p.id] = p.grid })
  rest.placed.forEach((p) => { grids[p.id] = p.grid })
  return { grids, rows: Math.min(GRID_MAX, Math.max(top.bottom, rest.bottom)) }
}

const TIDY_GROW = 2

function byPos(a, b) {
  return a.grid.r - b.grid.r || a.grid.c - b.grid.c || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** Pakuje listę w pełne rzędy od `startRow`. Szczelinę 1–2 kratek domyka ostatni kafelek rzędu. */
function packBand(list, cols, startRow) {
  const queue = list.map((it) => {
    const w = Math.max(1, Math.min(cols, it.grid.w || 1))
    const h = Math.max(1, Math.min(GRID_MAX, it.grid.h || 1))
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
    if (r + rowH - 1 > GRID_MAX) {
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
    const w = Math.max(1, Math.min(cols, it.grid.w))
    const h = Math.max(1, it.grid.h)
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
  return { cols: Math.min(GRID_MAX, cols), rows: Math.min(GRID_MAX, rows) }
}

/** Zmienione widgety: [{ id, grid }] */
export function diffGrids(before, after) {
  const out = []
  Object.keys(after).forEach((id) => {
    if (before[id] && !sameGrid(before[id], after[id])) out.push({ id, grid: after[id] })
  })
  return out
}
