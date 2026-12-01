export const NARRATIVE_LAYOUTS = ['row', 'columns', 'portrait', 'codex', 'spotlight']

export function normalizeCardLayout(value) {
  return NARRATIVE_LAYOUTS.includes(value) ? value : 'row'
}
