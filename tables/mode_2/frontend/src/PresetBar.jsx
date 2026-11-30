import { t } from './i18n.js'

/** Czy biezacy uklad na planszy rozni sie od zapisanego w gotowcu. */
export function isPresetDirty(preset, state) {
  if (!preset) return false
  if (preset.cols !== state.layout.cols || preset.rows !== state.layout.rows) return true
  const board = state.widgets.filter((w) => !w.shelf)
  const byId = {}
  preset.items.forEach((i) => { byId[i.id] = i })
  const known = preset.items.filter((i) => state.widgets.some((w) => w.id === i.id))
  if (board.length !== known.length) return true
  return board.some((w) => {
    const i = byId[w.id]
    if (!i) return true
    return i.grid.c !== w.grid.c || i.grid.r !== w.grid.r || i.grid.w !== w.grid.w || i.grid.h !== w.grid.h
      || !!i.visible !== !!w.visible || !!i.editable !== !!w.editable
  })
}

/** Pigulki z gotowymi ukladami (tylko MG). */
export default function PresetBar({ state, actions }) {
  const presets = state.presets || []
  return (
    <div className="presets">
      {presets.map((p) => {
        const active = state.activePreset === p.id
        const dirty = active && isPresetDirty(p, state)
        return (
          <span key={p.id} className={'preset' + (active ? ' is-active' : '')}>
            <button type="button" className="preset-main" onClick={() => actions.apply(p.id)} title={p.name}>
              {p.name}{dirty && <em className="badge" title={t('presetModified')}>*</em>}
            </button>
            {active && (
              <>
                {dirty && <button type="button" className="preset-tool" title={t('presetUpdate')} onClick={() => actions.update(p.id)}>{'\u21BB'}</button>}
                <button type="button" className="preset-tool" title={t('presetRenameTitle')} onClick={() => actions.rename(p.id, p.name)}>{'\u270E'}</button>
                <button type="button" className="preset-tool" title={t('presetDelete')} onClick={() => actions.remove(p.id)}>{'\u2715'}</button>
              </>
            )}
          </span>
        )
      })}
      <button type="button" className="preset-add" title={t('presetSaveCurrent')} onClick={actions.create}>+</button>
    </div>
  )
}
