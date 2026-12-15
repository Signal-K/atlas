import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useParams } from 'react-router-dom'
import './index.css'
import './styles/house.css'
import './styles/native.css'
import App from './App.tsx'
import { applyTheme, getStoredTheme, getSystemTheme } from './lib/theme.ts'
import { RootErrorBoundary } from './components/RootErrorBoundary.tsx'
// Share pages are their own entry points -- someone opening the app never
// needs them, and someone opening a share link never needs the app shell.
const SharePage = lazy(() => import('./views/SharePage.tsx').then((m) => ({ default: m.SharePage })))
const CityStampSharePage = lazy(() =>
  import('./views/CityStampSharePage.tsx').then((m) => ({ default: m.CityStampSharePage })),
)
import { initAnalytics } from './lib/analytics.ts'
import { startSyncQueue } from './lib/syncQueue.ts'
import { startViewportInsetTracking } from './lib/viewportInset.ts'
import { startDirtyFormBridge } from './lib/dirtyForms.ts'

applyTheme(getStoredTheme() ?? getSystemTheme())
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
systemTheme.addEventListener('change', () => { if (!getStoredTheme()) applyTheme(getSystemTheme()) })

initAnalytics()
startSyncQueue()
startViewportInsetTracking()
startDirtyFormBridge()

function SharePageRoute() {
  const { remoteId } = useParams<{ remoteId: string }>()
  return <SharePage remoteId={remoteId!} />
}

function CityStampSharePageRoute() {
  const { slug } = useParams<{ slug: string }>()
  return <CityStampSharePage slug={slug!} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="app-boot-status" role="status">
              Loading Atlas…
            </div>
          }
        >
          <Routes>
            <Route path="/p/:remoteId" element={<SharePageRoute />} />
            <Route path="/stamps/:slug" element={<CityStampSharePageRoute />} />
            <Route path="/*" element={<App />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </RootErrorBoundary>
  </StrictMode>,
)
