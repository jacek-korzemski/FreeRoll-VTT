import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchWidgetHtml } from './api.js'
import { buildSrcdoc, FRAME_CSP } from './srcdoc.js'

/** iframe z widgetem (sandbox bez allow-same-origin). Rejestruje sie w Hub po zaladowaniu. */
export default function WidgetFrame({ widget, hub, blocked }) {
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
