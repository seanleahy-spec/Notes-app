import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { DialogProvider } from '../components/dialogs'
import SettingsPage from '../features/settings/SettingsPage'
import { AWAY_MS, showTodayOnOpen } from '../features/today/prefs'
import { TodayOverlay } from '../features/today/TodayOverlay'
import { ShellContext } from './shell'
import { TabBar } from './TabBar'
import { rememberTab, startTab, tabForPath, tabs } from './tabs'
import { useVisualViewport } from './viewport'

function Shell() {
  const location = useLocation()
  const { keyboardOpen } = useVisualViewport()
  const [hideRequests, setHideRequests] = useState(0)

  const hideTabBar = useCallback(() => {
    setHideRequests((n) => n + 1)
    return () => setHideRequests((n) => n - 1)
  }, [])
  const shellApi = useMemo(() => ({ hideTabBar }), [hideTabBar])

  // Today summary: on a fresh launch, and when coming back after a while away.
  const onTodayTab = location.pathname.startsWith('/today')
  const [showToday, setShowToday] = useState(() => showTodayOnOpen() && !location.pathname.startsWith('/today'))
  useEffect(() => {
    let hiddenAt: number | null = null
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS && showTodayOnOpen()) setShowToday(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const activeTab = tabForPath(location.pathname)
  useEffect(() => {
    if (activeTab) rememberTab(activeTab)
  }, [activeTab])
  const showTabBar = hideRequests === 0 && !keyboardOpen

  return (
    <ShellContext.Provider value={shellApi}>
      <div
        className="app-shell"
        style={{ ['--accent' as string]: activeTab?.accent ?? 'var(--accent-default)' }}
      >
        <main className="app-content">
          <Suspense fallback={<div className="loading" />}>
            <Routes>
              {tabs.map((tab) => {
                const Component = tab.component
                return <Route key={tab.id} path={`${tab.path}/*`} element={<Component />} />
              })}
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to={startTab().path} replace />} />
            </Routes>
          </Suspense>
        </main>
        {showTabBar && <TabBar />}
      </div>
      {showToday && !onTodayTab && <TodayOverlay onClose={() => setShowToday(false)} />}
    </ShellContext.Provider>
  )
}

export default function App() {
  return (
    <HashRouter>
      <DialogProvider>
        <Shell />
      </DialogProvider>
    </HashRouter>
  )
}
