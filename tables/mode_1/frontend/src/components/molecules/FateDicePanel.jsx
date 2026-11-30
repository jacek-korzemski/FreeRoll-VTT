import { useCallback, useState } from 'react'
import { t } from '../../lang'
import { fateDiceTotal, rollFateDie } from '../../utils/fateDice'

function FateDicePanel({ playerName, onRoll }) {
  const [count, setCount] = useState(4)
  const [modifier, setModifier] = useState(0)
  const [isRolling, setIsRolling] = useState(false)

  const roll = useCallback(() => {
    if (count < 1 || isRolling) return
    setIsRolling(true)
    setTimeout(() => {
      const dice = Array.from({ length: count }, () => ({ value: rollFateDie() }))
      onRoll({
        player: playerName || 'Anonymous',
        type: 'fate',
        dice,
        modifier,
        total: fateDiceTotal(dice, modifier),
        timestamp: Date.now()
      })
      setIsRolling(false)
    }, 500)
  }, [count, modifier, isRolling, playerName, onRoll])

  return (
    <div className="fate-dice-panel">
      <div className="l5r-setup">
        <div className="l5r-dice-selector">
          <div className="l5r-selector-row">
            <div className="l5r-selector-label">
              <span className="fate-face plus fate-face-preview" aria-hidden="true">+</span>
              <label>{t('dice.fateDice')}</label>
            </div>
            <div className="l5r-counter">
              <button type="button" onClick={() => setCount(c => Math.max(1, c - 1))}>−</button>
              <span>{count}</span>
              <button type="button" onClick={() => setCount(c => Math.min(10, c + 1))}>+</button>
            </div>
          </div>
        </div>

        <div className="dice-modifier fate-modifier">
          <label>{t('dice.modifier')}</label>
          <div className="modifier-controls">
            <button type="button" onClick={() => setModifier(m => m - 1)}>−</button>
            <input
              type="number"
              value={modifier}
              onChange={(e) => setModifier(parseInt(e.target.value, 10) || 0)}
            />
            <button type="button" onClick={() => setModifier(m => m + 1)}>+</button>
          </div>
        </div>

        <button
          type="button"
          className="l5r-roll-btn"
          onClick={roll}
          disabled={isRolling}
        >
          {isRolling ? `🎲 ${t('dice.rolling')}` : `🎲 ${t('dice.roll')}`}
        </button>
      </div>
    </div>
  )
}

export default FateDicePanel
