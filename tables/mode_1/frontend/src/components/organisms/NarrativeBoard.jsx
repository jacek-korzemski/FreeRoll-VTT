// @appgraff screen.table-board
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../lang'
import { getImageSrc } from '../../utils/sidebarHelpers'
import { normalizeCardLayout } from '../../utils/narrativeLayout'
import NarrativeCardLibraryModal from './NarrativeCardLibraryModal'

function sameCardOrder(current, next) {
  if (current.length !== next.length) return false
  for (let i = 0; i < current.length; i += 1) {
    if (current[i].id !== next[i].id) return false
  }
  return true
}

function insertCard(cards, fromId, toId, place) {
  if (!fromId || !toId || fromId === toId) return null
  const from = cards.findIndex((card) => card.id === fromId)
  if (from < 0) return null
  const order = cards.slice()
  const [moved] = order.splice(from, 1)
  if (place === 'promote') {
    order.unshift(moved)
  } else {
    let insertAt = order.findIndex((card) => card.id === toId)
    if (insertAt < 0) return null
    if (place === 'after') insertAt += 1
    order.splice(insertAt, 0, moved)
  }
  return sameCardOrder(cards, order) ? null : order
}

function placeOnAxis(rect, clientX, clientY, axis) {
  if (axis === 'x') {
    return clientX < rect.left + rect.width / 2 ? 'before' : 'after'
  }
  return clientY < rect.top + rect.height / 2 ? 'before' : 'after'
}

function dragNode(event) {
  const target = event.target
  const el = target instanceof Element ? target : target?.parentElement
  if (!(el instanceof Element)) return null
  return el.closest('.narrative-card, .narrative-filmstrip-item')
}

function NarrativeCard({
  card,
  variant = 'row',
  featured = false,
  imageSrc,
  isGameMaster,
  handed,
  canMoveUp,
  canMoveDown,
  reorderable = false,
  dropMode = null,
  onGripDragStart,
  onGripDragEnd,
  onCardDragOver,
  onCardDrop,
  onUpdate,
  onRemove,
  onMove,
  onSave,
  onToggleHand,
}) {
  const [title, setTitle] = useState(card.title || '')
  const [body, setBody] = useState(card.body || '')
  const [focused, setFocused] = useState(false)
  const [lightbox, setLightbox] = useState(false)
  const [lightboxClosing, setLightboxClosing] = useState(false)
  const [saved, setSaved] = useState(false)
  const savedTimer = useRef(null)
  const zoomable = !!imageSrc

  const closeLightbox = () => {
    setLightboxClosing(true)
  }

  useEffect(() => {
    if (!focused) {
      setTitle(card.title || '')
      setBody(card.body || '')
    }
  }, [card.title, card.body, focused])

  useEffect(() => {
    setLightbox(false)
    setLightboxClosing(false)
  }, [imageSrc])

  useEffect(() => {
    if (!lightbox || !lightboxClosing) return undefined
    const timer = window.setTimeout(() => {
      setLightbox(false)
      setLightboxClosing(false)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [lightbox, lightboxClosing])

  useEffect(() => {
    if (!lightbox) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') closeLightbox()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox])

  const commit = () => {
    setFocused(false)
    if (title !== (card.title || '') || body !== (card.body || '')) {
      onUpdate(card.id, { title, body })
    }
  }

  const saveToLibrary = () => {
    setFocused(false)
    setSaved(false)
    if (title !== (card.title || '') || body !== (card.body || '')) {
      onUpdate(card.id, { title, body })
    }
    Promise.resolve(onSave?.({ id: card.id, src: card.src || '', title, body }))
      .then(() => {
        setSaved(true)
        if (savedTimer.current) window.clearTimeout(savedTimer.current)
        savedTimer.current = window.setTimeout(() => setSaved(false), 1600)
      })
      .catch(() => {})
  }

  useEffect(() => () => {
    if (savedTimer.current) window.clearTimeout(savedTimer.current)
  }, [])

  return (
    <article
      className={`narrative-card narrative-card--${variant}${featured ? ' is-featured' : ''} ${card.visible ? '' : 'is-hidden'}`}
      data-id={card.id}
      onDragOver={dropMode ? (event) => onCardDragOver?.(card.id, dropMode, event) : undefined}
      onDrop={dropMode ? (event) => onCardDrop?.(card.id, dropMode, event) : undefined}
    >
      {reorderable && (
        <button
          type="button"
          className="narrative-card-grip"
          draggable
          title={t('scenes.dragCard')}
          aria-label={t('scenes.dragCard')}
          onClick={(event) => event.preventDefault()}
          onDragStart={(event) => onGripDragStart?.(card.id, event)}
          onDragEnd={() => onGripDragEnd?.()}
        >
          <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
            <circle cx="2" cy="2" r="1.15" />
            <circle cx="8" cy="2" r="1.15" />
            <circle cx="2" cy="7" r="1.15" />
            <circle cx="8" cy="7" r="1.15" />
            <circle cx="2" cy="12" r="1.15" />
            <circle cx="8" cy="12" r="1.15" />
          </svg>
        </button>
      )}
      <div className="narrative-card-art">
        {imageSrc ? (
          <img
            className="narrative-card-image is-zoomable"
            src={imageSrc}
            alt=""
            draggable={false}
            onClick={() => {
              if (zoomable) {
                setLightboxClosing(false)
                setLightbox(true)
              }
            }}
          />
        ) : (
          <div className="narrative-card-image narrative-card-image-empty" />
        )}
      </div>
      {lightbox && imageSrc ? createPortal(
        <div
          className={`narrative-lightbox${lightboxClosing ? ' is-closing' : ''}`}
          onClick={closeLightbox}
          role="presentation"
        >
          <img src={imageSrc} alt="" />
        </div>,
        document.body,
      ) : null}
      <div className={`narrative-card-copy${isGameMaster ? '' : ' is-read'}`}>
        {isGameMaster ? (
          <>
            <input
              className="narrative-title"
              type="text"
              maxLength={120}
              value={title}
              placeholder={t('scenes.cardTitle')}
              onFocus={() => setFocused(true)}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={commit}
            />
            <textarea
              className="narrative-body"
              rows={variant === 'row' ? 6 : 3}
              maxLength={4000}
              value={body}
              placeholder={t('scenes.cardBody')}
              onFocus={() => setFocused(true)}
              onChange={(event) => setBody(event.target.value)}
              onBlur={commit}
            />
            <div className="narrative-card-actions">
              <div className="narrative-card-buttons">
                <button type="button" disabled={!canMoveUp} onClick={() => onMove(card.id, -1)}>
                  {t('scenes.moveUp')}
                </button>
                <button type="button" disabled={!canMoveDown} onClick={() => onMove(card.id, 1)}>
                  {t('scenes.moveDown')}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate(card.id, { visible: !card.visible })}
                >
                  {card.visible ? t('scenes.hideCard') : t('scenes.showCard')}
                </button>
                <button type="button" onClick={saveToLibrary}>
                  {saved ? t('scenes.savedToLibrary') : t('scenes.saveToLibrary')}
                </button>
                <button type="button" className="narrative-remove" onClick={() => onRemove(card.id)}>
                  {t('scenes.remove')}
                </button>
              </div>
              <label className="narrative-hand">
                <input
                  type="checkbox"
                  checked={!!handed}
                  onChange={() => onToggleHand?.()}
                />
                {t('handedCards.give')}
              </label>
            </div>
          </>
        ) : (
          <>
            <h3 className="narrative-title narrative-title-read">{card.title}</h3>
            <p className="narrative-body-read">{card.body}</p>
          </>
        )}
      </div>
    </article>
  )
}

function cardIsHanded(card, handedCards, sceneId) {
  if (card.libraryId) {
    return handedCards.some((item) => item.libraryId === card.libraryId)
  }
  return handedCards.some((item) => item.cardId === card.id && item.sceneId === sceneId)
}

function NarrativeBoard({
  cards,
  layout = 'row',
  background,
  isGameMaster,
  selectedAsset,
  selectedType,
  basePath,
  globalAssets = false,
  sceneId,
  handedCards = [],
  onAdd,
  onUpdate,
  onRemove,
  onReorder,
  onSave,
  onToggleHand,
  onLibraryChanged,
}) {
  const cardLayout = normalizeCardLayout(layout)
  const [hideAll, setHideAll] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [page, setPage] = useState(0)
  const listRef = useRef(null)
  const filmstripRef = useRef(null)
  const positionsRef = useRef(null)
  const scrollRef = useRef(null)
  const dragIdRef = useRef(null)
  const dropHintRef = useRef(null)
  const suppressClickRef = useRef(false)
  const canAddSelection = !!(
    selectedAsset?.src
    && (selectedType === 'token' || selectedType === 'map')
  )
  const backgroundStyle = background?.src
    ? { backgroundImage: `url("${getImageSrc(background.src, basePath)}")` }
    : undefined

  useEffect(() => {
    setPage(0)
  }, [sceneId])

  useEffect(() => {
    setPage((prev) => {
      if (cards.length === 0) return 0
      return Math.min(prev, cards.length - 1)
    })
  }, [cards.length])

  useEffect(() => {
    if (cardLayout !== 'codex') return undefined
    const strip = filmstripRef.current
    const node = strip?.querySelector('.is-active')
    if (!strip || !node) return undefined
    const left = node.offsetLeft
    const right = left + node.offsetWidth
    if (left < strip.scrollLeft) {
      strip.scrollLeft = left
    } else if (right > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = right - strip.clientWidth
    }
    return undefined
  }, [page, cardLayout, cards.length])

  useLayoutEffect(() => {
    const first = positionsRef.current
    positionsRef.current = null
    if (!first || !listRef.current) return undefined
    const nodes = listRef.current.querySelectorAll('.narrative-card')
    nodes.forEach((node) => {
      const prev = first.get(node.dataset.id)
      if (!prev) return
      const box = node.getBoundingClientRect()
      const dx = prev.left - box.left
      const dy = prev.top - box.top
      if (!dx && !dy) return
      node.style.transition = 'none'
      node.style.transform = `translate(${dx}px, ${dy}px)`
      node.getBoundingClientRect()
      node.style.transition = 'transform 220ms ease'
      node.style.transform = ''
    })
    return undefined
  }, [cards])

  const snapshotPositions = () => {
    if (!listRef.current) return
    const first = new Map()
    listRef.current.querySelectorAll('.narrative-card').forEach((node) => {
      if (!node.dataset.id) return
      const box = node.getBoundingClientRect()
      first.set(node.dataset.id, { left: box.left, top: box.top })
    })
    positionsRef.current = first
  }

  const applyOrder = (order, followId) => {
    snapshotPositions()
    if (followId) {
      const newIndex = order.findIndex((card) => card.id === followId)
      if (newIndex >= 0) setPage(newIndex)
    }
    onReorder(order)
  }

  const moveCard = (cardId, direction) => {
    const index = cards.findIndex((card) => card.id === cardId)
    const next = index + direction
    if (index < 0 || next < 0 || next >= cards.length) return
    const order = cards.slice()
    const [moved] = order.splice(index, 1)
    order.splice(next, 0, moved)
    snapshotPositions()
    if (cardLayout === 'codex') {
      const newIndex = order.findIndex((card) => card.id === cardId)
      if (newIndex >= 0) setPage(newIndex)
    }
    onReorder(order)
  }

  const clearDropHint = () => {
    const el = dropHintRef.current?.el
    if (el) el.classList.remove('drop-before', 'drop-after', 'drop-x', 'is-drop-slot')
    dropHintRef.current = null
  }

  const endDrag = () => {
    dragIdRef.current = null
    clearDropHint()
    listRef.current?.querySelectorAll('.is-dragging').forEach((node) => {
      node.classList.remove('is-dragging')
    })
  }

  const markDrop = (el, place, axis) => {
    const prev = dropHintRef.current
    if (prev?.el === el && prev.place === place && prev.axis === axis) return
    if (prev?.el && prev.el !== el) {
      prev.el.classList.remove('drop-before', 'drop-after', 'drop-x', 'is-drop-slot')
    }
    el.classList.remove('drop-before', 'drop-after', 'drop-x', 'is-drop-slot')
    if (place === 'promote') {
      el.classList.add('is-drop-slot')
    } else {
      el.classList.add(place === 'before' ? 'drop-before' : 'drop-after')
      if (axis === 'x') el.classList.add('drop-x')
    }
    dropHintRef.current = { el, place, axis }
  }

  const scrollWhileDragging = (clientX, clientY) => {
    const scroller = scrollRef.current
    if (scroller) {
      const rect = scroller.getBoundingClientRect()
      if (clientY < rect.top + 48) scroller.scrollTop -= 16
      else if (clientY > rect.bottom - 48) scroller.scrollTop += 16
    }
    const strip = filmstripRef.current
    if (strip) {
      const rect = strip.getBoundingClientRect()
      if (clientX < rect.left + 40) strip.scrollLeft -= 18
      else if (clientX > rect.right - 40) strip.scrollLeft += 18
    }
  }

  const beginDrag = (cardId, node, event) => {
    if (!isGameMaster || !node) return
    dragIdRef.current = cardId
    suppressClickRef.current = true
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', cardId)
    node.classList.add('is-dragging')
  }

  const finishGripDrag = () => {
    endDrag()
    window.setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
  }

  const hoverDrop = (cardId, dropMode, event) => {
    if (!isGameMaster || dragIdRef.current == null) return
    const el = dragNode(event)
    if (!el) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dragIdRef.current === cardId) {
      clearDropHint()
      return
    }
    if (dropMode === 'promote') {
      markDrop(el, 'promote', 'promote')
      return
    }
    const rect = el.getBoundingClientRect()
    const place = placeOnAxis(rect, event.clientX, event.clientY, dropMode)
    markDrop(el, place, dropMode)
  }

  const commitDrop = (cardId, dropMode, event) => {
    if (!isGameMaster || dragIdRef.current == null) return
    const el = dragNode(event)
    if (!el) return
    event.preventDefault()
    const fromId = dragIdRef.current
    const hinted = dropHintRef.current?.el === el ? dropHintRef.current.place : null
    const place = hinted || (dropMode === 'promote' ? 'promote' : 'before')
    const shownId = cardLayout === 'codex' ? cards[page]?.id : null
    endDrag()
    const order = insertCard(cards, fromId, cardId, place)
    if (order) applyOrder(order, shownId)
  }

  const canReorder = !!(isGameMaster && cards.length > 1)

  const renderCard = (card, index, variant, featured = false, dropMode = null) => (
    <NarrativeCard
      key={card.id}
      card={card}
      variant={variant}
      featured={featured}
      imageSrc={card.src ? getImageSrc(card.src, basePath) : ''}
      isGameMaster={isGameMaster}
      handed={cardIsHanded(card, handedCards, sceneId)}
      canMoveUp={index > 0}
      canMoveDown={index < cards.length - 1}
      reorderable={canReorder && variant !== 'page'}
      dropMode={canReorder ? dropMode : null}
      onGripDragStart={(cardId, event) => {
        beginDrag(cardId, event.currentTarget.closest('.narrative-card'), event)
      }}
      onGripDragEnd={finishGripDrag}
      onCardDragOver={hoverDrop}
      onCardDrop={commitDrop}
      onUpdate={onUpdate}
      onRemove={onRemove}
      onMove={moveCard}
      onSave={onSave}
      onToggleHand={() => onToggleHand?.({
        handed: !cardIsHanded(card, handedCards, sceneId),
        cardId: card.id,
      })}
    />
  )

  let board = null
  if (cards.length > 0 && cardLayout === 'codex') {
    const shown = cards[page]
    board = (
      <div className="narrative-codex" ref={listRef}>
        {shown ? renderCard(shown, page, 'page') : null}
        <div className="narrative-filmstrip" ref={filmstripRef}>
          {cards.map((card, index) => {
            const thumb = card.src ? getImageSrc(card.src, basePath) : ''
            return (
              <button
                key={card.id}
                type="button"
                data-id={card.id}
                draggable={canReorder}
                className={`narrative-filmstrip-item${index === page ? ' is-active' : ''}${card.visible ? '' : ' is-hidden'}${canReorder ? ' is-sortable' : ''}`}
                title={card.title || t('scenes.unnamed')}
                onClick={() => {
                  if (suppressClickRef.current) return
                  setPage(index)
                }}
                onDragStart={canReorder ? (event) => beginDrag(card.id, event.currentTarget, event) : undefined}
                onDragEnd={canReorder ? finishGripDrag : undefined}
                onDragOver={canReorder ? (event) => hoverDrop(card.id, 'x', event) : undefined}
                onDrop={canReorder ? (event) => commitDrop(card.id, 'x', event) : undefined}
              >
                {thumb ? (
                  <img src={thumb} alt="" draggable={false} />
                ) : (
                  <span className="narrative-filmstrip-empty" />
                )}
                <span>{card.title || t('scenes.unnamed')}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  } else if (cards.length > 0 && cardLayout === 'spotlight') {
    const rest = cards.slice(1)
    board = (
      <div className={`narrative-spotlight${rest.length ? '' : ' is-solo'}`} ref={listRef}>
        {renderCard(cards[0], 0, 'portrait', true, 'promote')}
        {rest.length > 0 && (
          <div className="narrative-rail">
            {rest.map((card, index) => renderCard(card, index + 1, 'compact', false, 'y'))}
          </div>
        )}
      </div>
    )
  } else if (cards.length > 0) {
    const variant = cardLayout === 'portrait' ? 'portrait' : 'row'
    const axis = cardLayout === 'columns' || cardLayout === 'portrait' ? 'x' : 'y'
    board = (
      <div className="narrative-list" data-layout={cardLayout} ref={listRef}>
        {cards.map((card, index) => renderCard(card, index, variant, false, axis))}
      </div>
    )
  }

  return (
    <div className={`narrative-board narrative-board--${cardLayout}`}>
      <div className="narrative-scene-bg" style={backgroundStyle} />
      <div
        className="narrative-scroll"
        ref={scrollRef}
        onDragOver={(event) => {
          if (dragIdRef.current == null) return
          scrollWhileDragging(event.clientX, event.clientY)
        }}
      >
        <div className="narrative-toolbar">
          <button type="button" onClick={() => setHideAll((prev) => !prev)}>
            {hideAll ? t('scenes.showCards') : t('scenes.hideAll')}
          </button>
          {isGameMaster && (
            <button
              type="button"
              disabled={!canAddSelection}
              onClick={() => onAdd({
                src: selectedAsset.src,
                title: selectedAsset.name || '',
              })}
            >
              {t('scenes.addCard')}
            </button>
          )}
          {isGameMaster && (
            <button type="button" onClick={() => setLibraryOpen(true)}>
              {t('scenes.library')}
            </button>
          )}
          {isGameMaster && !canAddSelection && (
            <span className="board-hint">{t('scenes.addCardHint')}</span>
          )}
        </div>
        {hideAll ? null : (
          <>
            {cards.length === 0 && <p className="board-hint">{t('scenes.noCards')}</p>}
            {board}
          </>
        )}
      </div>
      {libraryOpen && (
        <NarrativeCardLibraryModal
          basePath={basePath}
          globalAssets={globalAssets}
          handedCards={handedCards}
          onClose={() => setLibraryOpen(false)}
          onAdd={onAdd}
          onToggleHand={onToggleHand}
          onChanged={onLibraryChanged}
        />
      )}
    </div>
  )
}

export default NarrativeBoard
