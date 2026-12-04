import PdfHost from './PdfHost.jsx'
import { t } from './i18n.js'

export default function PdfNative(props) {
  return (
    <PdfHost {...props}>
      {(view) => {
        if (view.hint) return <div className="pdf-empty">{view.hint}</div>
        if (view.loading) return <div className="pdf-empty">{t('pdfLoading')}</div>
        if (!view.url) return <div className="pdf-empty">{t('pdfSelect')}</div>
        return <iframe className="pdf-native-frame" src={view.url} title={view.name || 'PDF'} />
      }}
    </PdfHost>
  )
}
