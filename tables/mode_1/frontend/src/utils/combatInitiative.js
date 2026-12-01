function clampTurn(value) {
  const number = parseInt(value, 10)
  if (!Number.isFinite(number)) return 1
  return Math.max(1, Math.min(999, number))
}

export function resolveInitiative(combatants, order, mark) {
  const ids = []
  const known = new Set()
  for (const combatant of combatants || []) {
    const id = combatant?.id
    if (!id || known.has(id)) continue
    known.add(id)
    ids.push(id)
  }
  const next = []
  const seen = new Set()
  if (Array.isArray(order)) {
    for (const id of order) {
      if (known.has(id) && !seen.has(id)) {
        next.push(id)
        seen.add(id)
      }
    }
  }
  for (const id of ids) {
    if (!seen.has(id)) next.push(id)
  }
  const nextMark = next.includes(mark) ? mark : (next[0] ?? null)
  return { order: next, mark: nextMark }
}

export function stepInitiative(order, mark, turn, direction) {
  const safeTurn = clampTurn(turn)
  if (!order.length) return { order: order.slice(), mark, turn: safeTurn }
  if (direction < 0) {
    const first = order[0]
    const nextOrder = [order[order.length - 1], ...order.slice(0, -1)]
    const nextTurn = first === mark && safeTurn > 1 ? safeTurn - 1 : safeTurn
    return { order: nextOrder, mark, turn: nextTurn }
  }
  const nextOrder = [...order.slice(1), order[0]]
  let nextMark = mark
  if (!nextMark || !nextOrder.includes(nextMark)) nextMark = nextOrder[0]
  const nextTurn = nextOrder[0] === nextMark ? Math.min(999, safeTurn + 1) : safeTurn
  return { order: nextOrder, mark: nextMark, turn: nextTurn }
}
