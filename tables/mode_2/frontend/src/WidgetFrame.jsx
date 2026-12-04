import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { fetchWidgetHtml } from './api.js'
import { buildSrcdoc, FRAME_CSP } from './srcdoc.js'
import PdfNative from './PdfNative.jsx'

const PdfLegacy = lazy(() => import('./PdfLegacy.jsx'))

function IframeWidget({ widget, hub, blocked }) {
  const iframeRef = useRef(null)
  const [html, setHtml] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setHtml(null)
    setError('')
    fetchWidgetHtml(widget.id)
      .then((text) => { if (alive) setHtml(text) })
      .catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [widget.id, widget.src])

  const srcDoc = useMemo(() => (html == null ? null : buildSrcdoc(html)), [html])

  useEffect(() => {
    const el = iframeRef.current
    if (!el || srcDoc == null) return undefined
    // srcdoc w sandboxie potrafi wymienić okno po pierwszym attach. Podpinaj też po load.
    const hook = () => hub.attach(widget.id, el.contentWindow, el)
    hook()
    el.addEventListener('load', hook)
    return () => {
      el.removeEventListener('load', hook)
      hub.detach(widget.id)
    }
  }, [hub, widget.id, srcDoc])

  if (error) return <div className="widget-error">Widget: {error}</div>
  if (srcDoc == null) return <div className="widget-loading" />

  return (
    <iframe
      ref={iframeRef}
      className="widget-frame"
      title={widget.title}
      data-wid={widget.id}
      sandbox="allow-scripts"
      csp={FRAME_CSP}
      srcDoc={srcDoc}
      style={blocked ? { pointerEvents: 'none' } : undefined}
    />
  )
}

/** Ramka widgetu. `host` w manifeście rysuje komponent stołu zamiast iframe. */
export default function WidgetFrame({ widget, hub, blocked, me, mutate, pickAsset }) {
  const host = widget.manifest && widget.manifest.host
  if (host === 'pdf' || host === 'pdf-legacy') {
    const Viewer = host === 'pdf' ? PdfNative : PdfLegacy
    return (
      <Suspense fallback={<div className="widget-loading" />}>
        <Viewer widget={widget} me={me} mutate={mutate} pickAsset={pickAsset} blocked={blocked} />
      </Suspense>
    )
  }
  return <IframeWidget widget={widget} hub={hub} blocked={blocked} />
}
