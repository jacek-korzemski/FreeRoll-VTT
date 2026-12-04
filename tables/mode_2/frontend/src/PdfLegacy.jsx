import { Component, useCallback, useEffect, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import PdfHost from './PdfHost.jsx'
import { t } from './i18n.js'

try {
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()
} catch (e) {
  pdfjs.GlobalWorkerOptions.workerSrc = ''
}

class PdfErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return <div className="pdf-empty">{this.state.error.message || 'PDF'}</div>
    }
    return this.props.children
  }
}

function LazyPage({ pageNumber, width, scrollRef }) {
  const [visible, setVisible] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { root: scrollRef.current || null, rootMargin: '200px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [scrollRef])

  const placeholder = width ? Math.round(width * 1.414) : 480
  return (
    <div ref={ref} className="pdf-sheet" style={visible ? undefined : { minHeight: placeholder }}>
      {visible && (
        <Page pageNumber={pageNumber} width={width} renderTextLayer={false} renderAnnotationLayer={false} />
      )}
    </div>
  )
}

function LegacyView({ url, loading }) {
  const [pages, setPages] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [width, setWidth] = useState(0)
  const scroller = useRef(null)
  const pan = useRef(null)

  useEffect(() => {
    const el = scroller.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    setWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [url])

  useEffect(() => {
    setPages(0)
    if (scroller.current) scroller.current.scrollTo(0, 0)
  }, [url])

  const endPan = useCallback(() => {
    const state = pan.current
    const root = scroller.current
    pan.current = null
    if (!state || !root) return
    root.classList.remove('is-panning')
    try {
      if (root.hasPointerCapture && root.hasPointerCapture(state.pointerId)) root.releasePointerCapture(state.pointerId)
    } catch (e) { /* ignore */ }
  }, [])

  const onPointerDown = (event) => {
    if (!url || event.button !== 0) return
    const root = scroller.current
    if (!root) return
    pan.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
    root.classList.add('is-panning')
    try { root.setPointerCapture(event.pointerId) } catch (e) { /* ignore */ }
  }
  const onPointerMove = (event) => {
    const state = pan.current
    const root = scroller.current
    if (!state || !root || state.pointerId !== event.pointerId) return
    root.scrollLeft -= event.clientX - state.x
    root.scrollTop -= event.clientY - state.y
    state.x = event.clientX
    state.y = event.clientY
  }

  const pageWidth = width ? Math.max(120, Math.min(width - 24, 1024) * (zoom / 100)) : undefined

  return (
    <div className="pdf-legacy">
      <div
        className="pdf-view"
        ref={scroller}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        {loading && <div className="pdf-empty">{t('pdfLoading')}</div>}
        {!loading && !url && <div className="pdf-empty">{t('pdfSelect')}</div>}
        {!loading && url && (
          <PdfErrorBoundary key={url}>
            <Document file={url} onLoadSuccess={({ numPages }) => setPages(numPages)} loading={<div className="pdf-empty">{t('pdfLoading')}</div>}>
              {Array.from({ length: pages }, (_, i) => (
                <LazyPage key={i + 1} pageNumber={i + 1} width={pageWidth} scrollRef={scroller} />
              ))}
            </Document>
          </PdfErrorBoundary>
        )}
      </div>
      {url && (
        <div className="pdf-zoom">
          <button type="button" onClick={() => setZoom((z) => Math.max(50, z - 10))} disabled={zoom <= 50}>−</button>
          <input type="range" min={50} max={200} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          <span>{zoom}%</span>
          <button type="button" onClick={() => setZoom(100)} disabled={zoom === 100}>100%</button>
          <button type="button" onClick={() => setZoom((z) => Math.min(200, z + 10))} disabled={zoom >= 200}>+</button>
        </div>
      )}
    </div>
  )
}

export default function PdfLegacy(props) {
  return (
    <PdfHost {...props}>
      {(view) => <LegacyView url={view.url} loading={view.loading} />}
    </PdfHost>
  )
}
