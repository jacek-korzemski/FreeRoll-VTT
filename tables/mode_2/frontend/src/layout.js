/** Czyste funkcje ukladu siatki. Widget: { id, grid: { c, r, w, h } }, wiersze i kolumny liczone od 1.
 *  Kratka ma 16×16 px, bez odstępu. Pozycja zawsze skacze do kratki.
 *  Przesuwanie nie rozpycha sasiadow: prostokaty moga na siebie nachodzic.
 *  Nowy widget szuka pierwszego wolnego miejsca i zostawia jedna kratke od krawedzi oraz od innych okien.
 *  Od 1024 px kolumn jest tyle, ile wejdzie. Ponizej zostaje 64, a plansza przewija sie w bok.
 */

export function overlaps(a, b) {
  return a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h
}

export function sameGrid(a, b) {
  return !!a && !!b && a.c === b.c && a.r === b.r && a.w === b.w && a.h === b.h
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
/** Pusta kratka między automatycznie położonym widgetem a krawędzią siatki i innymi oknami. */
export const PLACE_GAP = 1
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

/** Pozycja zapisana w profilu: mieści się w siatce, niezależnie od bieżącej szerokości okna. */
export function validLocal(g, cols) {
  return !!g && g.c >= 1 && g.r >= 1 && g.w >= MIN_W && g.h >= MIN_H
    && g.c + g.w - 1 <= cols && g.r + g.h - 1 <= GRID_MAX_ROWS
}

function crowds(occupied, cand, gap) {
  if (!occupied) return false
  if (gap <= 0) return overlaps(occupied, cand)
  return overlaps(
    { c: occupied.c - gap, r: occupied.r - gap, w: occupied.w + gap * 2, h: occupied.h + gap * 2 },
    cand,
  )
}

/**
 * Pierwszy prostokąt z marginesem `gap` od krawędzi (`cols` × `rowLimit`) i od `taken`.
 * Zwraca null, gdy takiego miejsca nie ma.
 */
export function findGappedSpot(taken, w, h, cols, rowLimit, gap = PLACE_GAP) {
  const widthLimit = Math.max(1, cols)
  const heightLimit = Math.max(1, rowLimit)
  const pad = Math.max(0, gap)
  const innerW = widthLimit - pad * 2
  const innerH = heightLimit - pad * 2
  if (innerW < MIN_W || innerH < MIN_H) return null
  const width = Math.max(MIN_W, Math.min(w, innerW))
  const height = Math.max(MIN_H, Math.min(h, innerH))
  const cHi = widthLimit - pad
  const rHi = heightLimit - pad
  for (let r = 1 + pad; r + height - 1 <= rHi; r++) {
    for (let c = 1 + pad; c + width - 1 <= cHi; c++) {
      const cand = { c, r, w: width, h: height }
      if (!taken.some((g) => crowds(g, cand, pad))) return cand
    }
  }
  return null
}

/**
 * Pierwsza wolna kratka od lewej, wiersz po wierszu, w szerokości `cols`, z odstępem jednej kratki.
 * Gdy siatka jest pełna, kładzie widget pod spodem (może stykać się z sąsiadem).
 * `taken` to lista zajętych prostokątów { c, r, w, h }.
 */
export function findFreeSpot(taken, w, h, cols) {
  const found = findGappedSpot(taken, w, h, cols, GRID_MAX_ROWS, PLACE_GAP)
  if (found) return found
  const width = Math.max(MIN_W, Math.min(w, cols))
  const height = Math.max(MIN_H, Math.min(h, GRID_MAX_ROWS))
  const bottom = taken.reduce((m, g) => Math.max(m, (g && g.r + g.h - 1) || 0), 0)
  return { c: 1, r: Math.max(1, Math.min(bottom + 1, GRID_MAX_ROWS - height + 1)), w: width, h: height }
}

/** Czy automatyczne miejsce styka się z krawędzią albo z innym oknem. */
export function spotTouches(taken, cand, cols) {
  const gap = PLACE_GAP
  if (!cand) return true
  if (cand.c < 1 + gap || cand.r < 1 + gap) return true
  if (cand.c + cand.w - 1 > cols - gap) return true
  if (cand.r + cand.h - 1 > GRID_MAX_ROWS - gap) return true
  return taken.some((g) => crowds(g, cand, gap))
}

/**
 * Układ gracza. Zapisane `saved[id].grid` zostaje, gdy mieści się w siatce.
 * Reszta dostaje pierwsze wolne miejsce w szerokości okna. Rozmiar bierze z `w.grid`.
 */
export function resolveLocalGrids(widgets, saved, cols) {
  const grids = {}
  const fresh = {}
  const taken = []
  const missing = []
  widgets.forEach((w) => {
    const o = saved && saved[w.id]
    if (o && validLocal(o.grid, GRID_MAX_COLS)) {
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

export function gridExtent(map, minCols, minRows) {
  let cols = minCols
  let rows = minRows
  Object.values(map).forEach((g) => {
    if (!g) return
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
