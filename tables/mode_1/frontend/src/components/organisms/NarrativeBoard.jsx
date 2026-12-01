// @appgraff screen.table-board
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../lang'
import { getImageSrc } from '../../utils/sidebarHelpers'
import { normalizeCardLayout } from '../../utils/narrativeLayout'
import NarrativeCardLibraryModal from './NarrativeCardLibraryModal'

function NarrativeCard({
  card,
  variant = 'row',
  featured = false,
  imageSrc,
  isGameMaster,
  handed,
  canMoveUp,
  canMoveDown,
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
    >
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

  const moveCard = (cardId, direction) => {
    const index = cards.findIndex((card) => card.id === cardId)
    const next = index + direction
    if (index < 0 || next < 0 || next >= cards.length) return
    if (listRef.current) {
      const first = new Map()
      listRef.current.querySelectorAll('.narrative-card').forEach((node) => {
        const box = node.getBoundingClientRect()
        first.set(node.dataset.id, { left: box.left, top: box.top })
      })
      positionsRef.current = first
    }
    const order = cards.slice()
    const [moved] = order.splice(index, 1)
    order.splice(next, 0, moved)
    if (cardLayout === 'codex') {
      const newIndex = order.findIndex((card) => card.id === cardId)
      if (newIndex >= 0) setPage(newIndex)
    }
    onReorder(order)
  }

  const renderCard = (card, index, variant, featured = false) => (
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
                className={`narrative-filmstrip-item${index === page ? ' is-active' : ''}${card.visible ? '' : ' is-hidden'}`}
                onClick={() => setPage(index)}
                title={card.title || t('scenes.unnamed')}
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
        {renderCard(cards[0], 0, 'portrait', true)}
        {rest.length > 0 && (
          <div className="narrative-rail">
            {rest.map((card, index) => renderCard(card, index + 1, 'compact'))}
          </div>
        )}
      </div>
    )
  } else if (cards.length > 0) {
    const variant = cardLayout === 'portrait' ? 'portrait' : 'row'
    board = (
      <div className="narrative-list" data-layout={cardLayout} ref={listRef}>
        {cards.map((card, index) => renderCard(card, index, variant))}
      </div>
    )
  }

  return (
    <div className={`narrative-board narrative-board--${cardLayout}`}>
      <div className="narrative-scene-bg" style={backgroundStyle} />
      <div className="narrative-scroll">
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
