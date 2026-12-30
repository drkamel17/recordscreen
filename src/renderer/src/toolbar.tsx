import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { AppSettings } from '../../shared/types'
import { MiniToolbar } from './components/MiniToolbar'
import { useTheme } from './hooks/useTheme'
import { I18nProvider } from './i18n'
import './styles.css'

function ToolbarRoot(): JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const language = settings?.language ?? 'ar'

  useTheme(settings?.theme ?? 'dark')

  useEffect(() => {
    let alive = true
    void window.api.getSettings().then((result) => {
      if (alive && result.ok) setSettings(result.value)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  }, [language])

  return (
    <I18nProvider language={language}>
      <MiniToolbar />
    </I18nProvider>
  )
}

const container = document.getElementById('root')
if (!container) throw new Error('root element missing')

createRoot(container).render(<ToolbarRoot />)
