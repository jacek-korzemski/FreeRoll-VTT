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

/**
 * Stawia widget `id` w miejscu `grid`. Kolidujacych sasiadow spycha w dol (rekurencyjnie).
 * items: [{ id, grid }] - tylko widgety na planszy.
 * Zwraca { ok, grids } gdzie grids to mapa id -> grid dla wszystkich elementow.
 * ok = false, gdy ktorys widget musialby wypasc poza dolna krawedz albo `grid` jest poza siatka.
 */
export function placeWithPush(items, id, grid, cols, rows) {
  const grids = {}
  items.forEach((it) => { grids[it.id] = { ...it.grid } })
  if (!inBounds(grid, cols, rows)) return { ok: false, grids }
  grids[id] = { ...grid }
  const order = items.map((it) => it.id)
  const queue = [id]
  let guard = 0
  while (queue.length) {
    if (++guard > 5000) return { ok: false, grids }
    const cur = queue.shift()
    const g = grids[cur]
    // sasiedzi od gory do dolu, zeby spychanie bylo przewidywalne
    const hits = order
      .filter((o) => o !== cur && o !== id && overlaps(grids[o], g))
      .sort((a, b) => grids[a].r - grids[b].r || grids[a].c - grids[b].c)
    for (const o of hits) {
      if (!overlaps(grids[o], g)) continue
      let r = g.r + g.h
      if (overlaps({ ...grids[o], r }, grids[id])) r = grids[id].r + grids[id].h
      grids[o] = { ...grids[o], r }
      if (grids[o].r + grids[o].h - 1 > rows) return { ok: false, grids }
      queue.push(o)
    }
  }
  // kontrola koncowa (pomijamy pary, ktore nakladaly sie juz przed ruchem)
  const orig = {}
  items.forEach((it) => { orig[it.id] = it.grid })
  const moved = (k) => k === id || !sameGrid(orig[k], grids[k])
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      const a = order[i]
      const b = order[j]
      if ((moved(a) || moved(b)) && overlaps(grids[a], grids[b])) return { ok: false, grids }
    }
  }
  return { ok: true, grids }
}

/** Zmienione widgety: [{ id, grid }] */
export function diffGrids(before, after) {
  const out = []
  Object.keys(after).forEach((id) => {
    if (before[id] && !sameGrid(before[id], after[id])) out.push({ id, grid: after[id] })
  })
  return out
}
