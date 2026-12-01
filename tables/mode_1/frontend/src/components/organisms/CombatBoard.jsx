// @appgraff screen.table-board
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../../lang'
import { getActiveAssetDrag, getImageSrc } from '../../utils/sidebarHelpers'
import { getTableItem, setTableItem } from '../../utils/tableStorage'

const INITIATIVE_OPEN_KEY = 'vtt_combat_initiative_open'
const NARROW_QUERY = '(max-width: 575.98px)'

function clampPercent(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.round(Math.max(0, Math.min(100, number)) * 100) / 100
}

function clampTurn(value) {
  const number = parseInt(value, 10)
  if (!Number.isFinite(number)) return 1
  return Math.max(1, Math.min(999, number))
}

function readInitiativeOpen() {
  return getTableItem(INITIATIVE_OPEN_KEY) !== '0'
}

function readNarrow() {
  return typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches
}

function defaultPosition(combatant, indexOnSide) {
  const hasX = Number.isFinite(Number(combatant.x))
  const hasY = Number.isFinite(Number(combatant.y))
  if (hasX && hasY) return { x: clampPercent(combatant.x), y: clampPercent(combatant.y) }
  return {
    x: combatant.side === 'player' ? 62 : 8,
    y: Math.min(68, 12 + indexOnSide * 28),
  }
}

function TurnBanner({ turn, isGameMaster, onSetTurn }) {
  const [current, setCurrent] = useState(turn)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setCurrent(turn)
  }, [focused, turn])

  const commit = (nextTurn) => {
    const savedTurn = clampTurn(nextTurn)
    setCurrent(savedTurn)
    setFocused(false)
    if (savedTurn !== turn) onSetTurn(savedTurn)
  }

  if (!isGameMaster) {
    return (
      <div className="combat-turn">
        {t('scenes.turn', { turn })}
      </div>
    )
  }

  return (
    <div className="combat-turn">
      <button type="button" onClick={() => commit(Number(current) - 1)} aria-label="-">−</button>
      <span>{t('scenes.turnLabel')}</span>
      <input
        type="number"
        min="1"
        max="999"
        value={current}
        onFocus={() => setFocused(true)}
        onChange={(event) => setCurrent(event.target.value)}
        onBlur={() => commit(current)}
      />
      <button type="button" onClick={() => commit(Number(current) + 1)} aria-label="+">+</button>
    </div>
  )
}

function InitiativeStrip({ entries, isGameMaster, onHighlight, onReorder }) {
  const listRef = useRef(null)
  const dragRef = useRef(null)
  const positionsRef = useRef(null)
  const [overIndex, setOverIndex] = useState(null)
  const [draggingIndex, setDraggingIndex] = useState(null)
  const orderKey = entries.map((entry) => entry.id).join('\n')

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return undefined
    const chips = [...list.querySelectorAll('[data-init-id]')]
    const previous = positionsRef.current
    const next = new Map()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sliding = !reduce && previous && !dragRef.current
    chips.forEach((chip) => {
      const id = chip.dataset.initId
      const left = chip.offsetLeft
      next.set(id, left)
      if (!sliding) return
      const old = previous.get(id)
      if (old == null || Math.abs(old - left) < 1) return
      const dx = old - left
      chip.style.transition = 'none'
      chip.style.transform = `translateX(${dx}px)`
      chip.getBoundingClientRect()
      chip.style.transition = 'transform 0.42s cubic-bezier(0.22, 0.8, 0.24, 1)'
      chip.style.transform = 'translateX(0)'
      const clear = (event) => {
        if (event.propertyName !== 'transform') return
        chip.style.transition = ''
        chip.style.transform = ''
        chip.removeEventListener('transitionend', clear)
      }
      chip.addEventListener('transitionend', clear)
    })
    positionsRef.current = next
    return undefined
  }, [orderKey])

  useEffect(() => {
    const onMove = (event) => {
      const drag = dragRef.current
      const list = listRef.current
      if (!drag || !list) return
      if (Math.abs(event.clientX - drag.clientX) > 3 || Math.abs(event.clientY - drag.clientY) > 3) {
        drag.moved = true
      }
      const chips = [...list.querySelectorAll('[data-init-index]')]
      let over = chips.length
      for (let index = 0; index < chips.length; index += 1) {
        const rect = chips[index].getBoundingClientRect()
        if (event.clientX < rect.left + rect.width / 2) {
          over = index
          break
        }
      }
      drag.over = over
      setOverIndex(over)
    }
    const onUp = () => {
      const drag = dragRef.current
      if (!drag) return
      dragRef.current = null
      setOverIndex(null)
      setDraggingIndex(null)
      if (!drag.moved) return
      const next = drag.ids.slice()
      let to = drag.over
      if (to > drag.from) to -= 1
      if (to < 0 || to === drag.from) return
      const [moved] = next.splice(drag.from, 1)
      next.splice(to, 0, moved)
      if (next.some((id, index) => id !== drag.ids[index])) onReorder(next)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      dragRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [onReorder])

  const startDrag = (event, index) => {
    if (!isGameMaster || event.button !== 0) return
    event.preventDefault()
    dragRef.current = {
      from: index,
      over: index,
      clientX: event.clientX,
      clientY: event.clientY,
      moved: false,
      ids: entries.map((entry) => entry.id),
    }
    setDraggingIndex(index)
    setOverIndex(index)
  }

  return (
    <div className="combat-initiative-row" ref={listRef}>
      {entries.map((entry, index) => {
        const label = (entry.name || '').trim() || t('scenes.unnamed')
        return (
          <button
            key={entry.id}
            type="button"
            className={`combat-init-chip${entry.active ? ' is-current' : ''}${draggingIndex === index ? ' is-dragging' : ''}${overIndex === index ? ' is-drop-before' : ''}${isGameMaster ? '' : ' is-static'}`}
            data-init-index={index}
            data-init-id={entry.id}
            aria-label={label}
            title={label}
            onPointerDown={(event) => startDrag(event, index)}
            onMouseEnter={() => onHighlight(entry.id)}
            onMouseLeave={() => onHighlight(null)}
            onFocus={() => onHighlight(entry.id)}
            onBlur={() => onHighlight(null)}
          >
            {entry.src ? <img src={entry.src} alt="" draggable={false} /> : <span className="combat-init-fallback" />}
            {entry.active ? <span className="combat-init-arrow" aria-hidden="true" /> : null}
          </button>
        )
      })}
      {overIndex === entries.length ? <span className="combat-init-gap" aria-hidden="true" /> : null}
    </div>
  )
}

function CombatantUnit({
  combatant,
  indexOnSide,
  hideHp,
  isGameMaster,
  stageRef,
  open,
  highlighted,
  active,
  onToggle,
  onUpdate,
  onRemove,
}) {
  const [name, setName] = useState(combatant.name || '')
  const [notes, setNotes] = useState(combatant.notes || '')
  const [hp, setHp] = useState(combatant.hp ?? '')
  const [maxHp, setMaxHp] = useState(combatant.maxHp ?? '')
  const [nameFocused, setNameFocused] = useState(false)
  const [notesFocused, setNotesFocused] = useState(false)
  const [hpFocused, setHpFocused] = useState(false)
  const [live, setLive] = useState(null)
  const [flip, setFlip] = useState({ x: false, y: false })
  const dragRef = useRef(null)
  const tokenRef = useRef(null)
  const plateRef = useRef(null)
  const fallback = defaultPosition(combatant, indexOnSide)
  const x = live ? live.x : fallback.x
  const y = live ? live.y : fallback.y
  const ownToken = combatant.side === 'player'
  const canDrag = isGameMaster || ownToken
  const canEditNotes = isGameMaster || ownToken
  const canEditHp = isGameMaster || ownToken

  useEffect(() => {
    if (!nameFocused) setName(combatant.name || '')
  }, [combatant.name, nameFocused])

  useEffect(() => {
    if (!notesFocused) setNotes(combatant.notes || '')
  }, [combatant.notes, notesFocused])

  useEffect(() => {
    if (!hpFocused) {
      setHp(combatant.hp ?? '')
      setMaxHp(combatant.maxHp ?? '')
    }
  }, [combatant.hp, combatant.maxHp, hpFocused])

  useEffect(() => {
    const onMove = (event) => {
      const drag = dragRef.current
      const stage = stageRef.current
      if (!drag || !stage) return
      const rect = stage.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const next = {
        x: clampPercent(drag.x + ((event.clientX - drag.clientX) / rect.width) * 100),
        y: clampPercent(drag.y + ((event.clientY - drag.clientY) / rect.height) * 100),
      }
      if (Math.abs(event.clientX - drag.clientX) > 3 || Math.abs(event.clientY - drag.clientY) > 3) {
        drag.moved = true
      }
      drag.next = next
      setLive(next)
    }
    const onUp = () => {
      const drag = dragRef.current
      dragRef.current = null
      if (!drag) return
      setLive(null)
      if (!drag.moved) {
        onToggle(combatant.id)
        return
      }
      if (drag.next && (drag.next.x !== drag.x || drag.next.y !== drag.y)) {
        onUpdate(combatant.id, { x: drag.next.x, y: drag.next.y })
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [combatant.id, onToggle, onUpdate, stageRef])

  useLayoutEffect(() => {
    if (!open) {
      setFlip((prev) => (prev.x || prev.y ? { x: false, y: false } : prev))
      return undefined
    }
    const measure = () => {
      const stage = stageRef.current
      const token = tokenRef.current
      const plate = plateRef.current
      if (!stage || !token || !plate) return
      const stageRect = stage.getBoundingClientRect()
      const tokenRect = token.getBoundingClientRect()
      const gap = 8
      let limitRight = stageRect.right - 4
      let limitBottom = stageRect.bottom - 4
      const toolbar = document.querySelector('.bottom-panel-toolbar')
      if (toolbar) {
        const toolbarRect = toolbar.getBoundingClientRect()
        if (toolbarRect.top < limitBottom) limitBottom = toolbarRect.top - 4
      }
      const next = {
        x: tokenRect.right + gap + plate.offsetWidth > limitRight,
        y: tokenRect.top + plate.offsetHeight > limitBottom,
      }
      setFlip((prev) => (prev.x === next.x && prev.y === next.y ? prev : next))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open, x, y, hideHp, name, notes, hp, maxHp, stageRef])

  const commitName = () => {
    setNameFocused(false)
    if ((combatant.name || '') !== name) onUpdate(combatant.id, { name })
  }

  const commitNotes = () => {
    setNotesFocused(false)
    if ((combatant.notes || '') !== notes) onUpdate(combatant.id, { notes })
  }

  const commitHp = () => {
    setHpFocused(false)
    const nextHp = hp === '' ? null : Number(hp)
    const nextMax = maxHp === '' ? null : Number(maxHp)
    if (nextHp !== (combatant.hp ?? null) || nextMax !== (combatant.maxHp ?? null)) {
      onUpdate(combatant.id, { hp: nextHp, maxHp: nextMax })
    }
  }

  const startDrag = (event) => {
    if (event.button !== 0) return
    if (event.target.closest('input, textarea, button, .combat-plate')) return
    if (!canDrag) {
      onToggle(combatant.id)
      return
    }
    event.preventDefault()
    dragRef.current = { x, y, clientX: event.clientX, clientY: event.clientY, moved: false }
    setLive({ x, y })
  }

  const hpValue = Number(hp)
  const maxValue = Number(maxHp)
  const ratio = maxValue > 0 && Number.isFinite(hpValue)
    ? Math.max(0, Math.min(1, hpValue / maxValue))
    : 0
  const shownName = (name || '').trim()
  const side = combatant.side === 'player' ? 'player' : 'enemy'

  return (
    <article
      ref={tokenRef}
      className={`combat-unit combat-unit-${side}${open ? ' is-open' : ''}${canDrag ? '' : ' is-locked'}${flip.x ? ' flip-x' : ''}${flip.y ? ' flip-y' : ''}${highlighted ? ' is-highlighted' : ''}${active ? ' is-active' : ''}${shownName ? ' has-name' : ''}`}
      aria-expanded={open}
      data-combatant-id={combatant.id}
      data-side={side}
      data-active={active ? 'true' : 'false'}
      style={{ left: `${x}%`, top: `${y}%` }}
      onPointerDown={startDrag}
    >
      {active ? <span className="combat-active-arrow" aria-hidden="true" /> : null}
      {shownName ? <div className="combat-name-label">{shownName}</div> : null}
      {combatant.src ? (
        <img className="combat-portrait" src={combatant.src} alt="" draggable={false} />
      ) : (
        <div className="combat-portrait combat-portrait-empty" />
      )}
      {!hideHp && (
        <div className="combat-hp-under" aria-hidden="true">
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
      )}
      {open && (
      <div className="combat-plate" ref={plateRef}>
        {isGameMaster ? (
          <input
            className="combat-name-input"
            type="text"
            maxLength={80}
            value={name}
            placeholder={t('scenes.characterName')}
            onFocus={() => setNameFocused(true)}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
          />
        ) : (
          <h3 className="combat-name">{combatant.name || t('scenes.unnamed')}</h3>
        )}
        {!hideHp && (
          <div className="combat-hp">
            <div className="combat-hp-nums">
              <input
                type="number"
                min="0"
                max="99999"
                value={hp}
                readOnly={!canEditHp}
                aria-label={t('scenes.hpCurrent')}
                onFocus={() => { if (canEditHp) setHpFocused(true) }}
                onChange={(event) => setHp(event.target.value)}
                onBlur={commitHp}
              />
              <span>/</span>
              <input
                type="number"
                min="0"
                max="99999"
                value={maxHp}
                readOnly={!canEditHp}
                aria-label={t('scenes.hpMax')}
                onFocus={() => { if (canEditHp) setHpFocused(true) }}
                onChange={(event) => setMaxHp(event.target.value)}
                onBlur={commitHp}
              />
            </div>
          </div>
        )}
        {canEditNotes ? (
          <textarea
            className="combat-notes"
            rows={2}
            maxLength={2000}
            value={notes}
            placeholder={t('scenes.notes')}
            onFocus={() => setNotesFocused(true)}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={commitNotes}
          />
        ) : (combatant.notes || '').trim() ? (
          <p className="combat-notes-read">{combatant.notes}</p>
        ) : null}
        {isGameMaster && (
          <button type="button" className="combat-remove" onClick={() => onRemove(combatant.id)}>
            {t('scenes.remove')}
          </button>
        )}
      </div>
      )}
    </article>
  )
}

function CombatBoard({
  combatants,
  hideHp,
  background,
  turn,
  initiativeOrder,
  isGameMaster,
  basePath,
  onAdd,
  onUpdate,
  onRemove,
  onSetTurn,
  onStep,
  onReorder,
}) {
  const stageRef = useRef(null)
  const [openId, setOpenId] = useState(null)
  const [dropSide, setDropSide] = useState(null)
  const [tokenDrag, setTokenDrag] = useState(false)
  const [highlightId, setHighlightId] = useState(null)
  const [trackerOpen, setTrackerOpen] = useState(readInitiativeOpen)
  const [narrow, setNarrow] = useState(readNarrow)
  const [barOpen, setBarOpen] = useState(true)
  const barCollapsed = (narrow || readNarrow()) && !barOpen
  const toggleUnit = (id) => setOpenId((prev) => (prev === id ? null : id))
  const withSrc = combatants.map((combatant) => ({
    ...combatant,
    src: combatant.src ? getImageSrc(combatant.src, basePath) : '',
  }))
  const byId = new Map(withSrc.map((combatant) => [combatant.id, combatant]))
  const entries = (initiativeOrder || []).map((id, index) => {
    const combatant = byId.get(id)
    if (!combatant) return null
    return { ...combatant, active: index === 0 }
  }).filter(Boolean)
  const activeId = trackerOpen && !barCollapsed ? entries[0]?.id ?? null : null
  const sideIndex = { enemy: 0, player: 0 }
  const backgroundStyle = background?.src
    ? { backgroundImage: `url("${getImageSrc(background.src, basePath)}")` }
    : undefined

  useEffect(() => {
    const query = window.matchMedia(NARROW_QUERY)
    const onChange = () => setNarrow(query.matches)
    onChange()
    query.addEventListener('change', onChange)
    window.addEventListener('resize', onChange)
    return () => {
      query.removeEventListener('change', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [])

  const toggleTracker = () => {
    setTrackerOpen((prev) => {
      const next = !prev
      setTableItem(INITIATIVE_OPEN_KEY, next ? '1' : '0')
      return next
    })
    setHighlightId(null)
  }

  const spotFromEvent = (event) => {
    const stage = stageRef.current
    if (!stage) return null
    const rect = stage.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const xRaw = ((event.clientX - rect.left) / rect.width) * 100
    const yRaw = ((event.clientY - rect.top) / rect.height) * 100
    const side = xRaw < 50 ? 'enemy' : 'player'
    let x = clampPercent(xRaw)
    const y = clampPercent(yRaw)
    if (side === 'enemy') x = Math.min(x, 49.99)
    else x = Math.max(x, 50)
    return { x, y, side }
  }

  const tokenDragActive = () => getActiveAssetDrag()?.type === 'token'

  const updateDrop = (event) => {
    if (!tokenDragActive()) return false
    const target = event.target
    if (target instanceof Element && target.closest('.combat-toolbar')) {
      setDropSide(null)
      return false
    }
    const spot = spotFromEvent(event)
    if (!spot || (!isGameMaster && spot.side !== 'player')) {
      setDropSide(null)
      return false
    }
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    setDropSide((prev) => (prev === spot.side ? prev : spot.side))
    return true
  }

  const handleDragEnter = (event) => {
    if (!tokenDragActive()) return
    setTokenDrag(true)
    updateDrop(event)
  }

  const handleDragOver = (event) => {
    updateDrop(event)
  }

  const handleDragLeave = (event) => {
    const next = event.relatedTarget
    if (next instanceof Node && stageRef.current?.contains(next)) return
    setTokenDrag(false)
    setDropSide(null)
  }

  const readDroppedToken = (event) => {
    const active = getActiveAssetDrag()
    if (active?.type === 'token' && active.asset?.src) return active.asset
    try {
      const raw = event.dataTransfer?.getData('application/json')
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (parsed?.type !== 'token' || !parsed.src) return null
      return parsed
    } catch {
      return null
    }
  }

  const handleDrop = (event) => {
    setTokenDrag(false)
    setDropSide(null)
    if (!tokenDragActive() && !event.dataTransfer) return
    const target = event.target
    if (target instanceof Element && target.closest('.combat-toolbar')) return
    const spot = spotFromEvent(event)
    if (!spot || (!isGameMaster && spot.side !== 'player')) return
    const asset = readDroppedToken(event)
    if (!asset?.src) return
    event.preventDefault()
    onAdd({
      assetId: asset.id || '',
      src: asset.src,
      side: spot.side,
      name: asset.name || '',
      notes: '',
      hp: null,
      maxHp: null,
      x: spot.x,
      y: spot.y,
    })
  }

  useEffect(() => {
    const clear = () => {
      setTokenDrag(false)
      setDropSide(null)
    }
    window.addEventListener('dragend', clear)
    return () => window.removeEventListener('dragend', clear)
  }, [])

  const reorder = useCallback((ids) => {
    onReorder?.(ids)
  }, [onReorder])

  return (
    <div
      className={`combat-board${tokenDrag ? ' is-token-drag' : ''}`}
      ref={stageRef}
      data-drop-side={dropSide || ''}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="combat-scene-bg" style={backgroundStyle} />
      {dropSide && (
        <div className={`combat-drop combat-drop-${dropSide}`} aria-hidden="true">
          <span>{dropSide === 'player' ? t('scenes.dropPlayer') : t('scenes.dropEnemy')}</span>
        </div>
      )}
      <div className={`combat-toolbar${barCollapsed ? ' is-collapsed' : ''}`}>
        {!barCollapsed && (
          <>
            <div className="combat-toolbar-controls">
              <TurnBanner turn={turn} isGameMaster={isGameMaster} onSetTurn={onSetTurn} />
              {isGameMaster && (
                <div className="combat-turn combat-move">
                  <button
                    type="button"
                    disabled={entries.length === 0}
                    onClick={() => onStep?.(-1)}
                    aria-label={t('scenes.prevMove')}
                  >
                    −
                  </button>
                  <span>{t('scenes.moveLabel')}</span>
                  <button
                    type="button"
                    disabled={entries.length === 0}
                    onClick={() => onStep?.(1)}
                    aria-label={t('scenes.nextMove')}
                  >
                    +
                  </button>
                </div>
              )}
              <button
                type="button"
                className="combat-initiative-toggle"
                aria-expanded={trackerOpen}
                aria-label={trackerOpen ? t('scenes.hideInitiative') : t('scenes.showInitiative')}
                onClick={toggleTracker}
              >
                {trackerOpen ? t('scenes.hide') : t('scenes.show')}
              </button>
            </div>
            {trackerOpen && <div className="combat-toolbar-rule" />}
            {trackerOpen && (
              <InitiativeStrip
                entries={entries}
                isGameMaster={isGameMaster}
                onHighlight={setHighlightId}
                onReorder={reorder}
              />
            )}
          </>
        )}
        <button
          type="button"
          className={`combat-toolbar-collapse${barCollapsed ? '' : ' is-open'}`}
          aria-expanded={!barCollapsed}
          aria-label={barCollapsed ? t('scenes.showTopBar') : t('scenes.hideTopBar')}
          title={barCollapsed ? t('scenes.showTopBar') : t('scenes.hideTopBar')}
          onClick={() => setBarOpen((prev) => !prev)}
        >
          {barCollapsed ? '▼' : '▲'}
        </button>
      </div>
      {withSrc.length === 0 && <p className="combat-empty board-hint">{t('scenes.noCombatants')}</p>}
      {withSrc.map((combatant) => {
        const side = combatant.side === 'player' ? 'player' : 'enemy'
        const indexOnSide = sideIndex[side]
        sideIndex[side] += 1
        return (
          <CombatantUnit
            key={combatant.id}
            combatant={combatant}
            indexOnSide={indexOnSide}
            hideHp={hideHp}
            isGameMaster={isGameMaster}
            stageRef={stageRef}
            open={openId === combatant.id}
            highlighted={highlightId === combatant.id}
            active={activeId === combatant.id}
            onToggle={toggleUnit}
            onUpdate={onUpdate}
            onRemove={onRemove}
          />
        )
      })}
    </div>
  )
}

export default CombatBoard
