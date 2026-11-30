import { t } from '../../lang'

function faceKind(value) {
  if (value > 0) return 'plus'
  if (value < 0) return 'minus'
  return 'blank'
}

function faceLabel(value) {
  if (value > 0) return t('dice.fatePlus')
  if (value < 0) return t('dice.fateMinus')
  return t('dice.fateBlank')
}

export function FateFace({ value }) {
  const n = Number(value) || 0
  const kind = faceKind(n)
  const glyph = n > 0 ? '+' : n < 0 ? '−' : ''
  return (
    <span className={`fate-face ${kind}`} title={faceLabel(n)} aria-label={faceLabel(n)}>
      {glyph}
    </span>
  )
}

function FateRollDice({ dice }) {
  return (
    <div className="fate-faces">
      {(dice || []).map((die, index) => (
        <FateFace key={index} value={die.value} />
      ))}
    </div>
  )
}

export default FateRollDice
