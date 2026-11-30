/** Classic Fate/Fudge die: two +, two blanks, two −. */
export const FATE_FACES = [1, 1, 0, 0, -1, -1]

export function rollFateDie() {
  return FATE_FACES[Math.floor(Math.random() * FATE_FACES.length)]
}

export function fateDiceTotal(dice, modifier) {
  const sum = (dice || []).reduce((acc, die) => acc + (Number(die.value) || 0), 0)
  return sum + (Number(modifier) || 0)
}

export function formatFateSigned(n) {
  const value = Number(n) || 0
  return value > 0 ? `+${value}` : String(value)
}
