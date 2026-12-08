import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import './styles.css'
import { ApiError, queryClient, useMe } from './api'
import { setIdentityOwner } from './lib/identity'
import { Shell } from './components/Shell'
import { ErrorNote, Skeleton, ToastHost } from './components/ui'
import { SignIn } from './pages/SignIn'
import { Onboarding } from './pages/Onboarding'
import { Home } from './pages/Home'

const Library = lazy(() => import('./pages/Library'))
const AssetDetail = lazy(() => import('./pages/AssetDetail'))
const Matches = lazy(() => import('./pages/Matches'))
const Review = lazy(() => import('./pages/Review'))
const TakeAction = lazy(() => import('./pages/TakeAction'))
const Cases = lazy(() => import('./pages/Cases'))
const CaseDetail = lazy(() => import('./pages/CaseDetail'))
const Scans = lazy(() => import('./pages/Scans'))
const Settings = lazy(() => import('./pages/Settings'))

function Loading() {
  return <div className="flex flex-col gap-3 p-6"><Skeleton className="h-6 w-56" /><Skeleton className="h-4 w-96" /><Skeleton className="mt-4 h-64 w-full" /></div>
}

function Gate() {
  const me = useMe()
  if (me.isPending) return <Loading />
  if (me.error instanceof ApiError && me.error.status === 401) return <SignIn />
  if (me.isError) return <div className="p-6"><ErrorNote error={me.error} onRetry={() => me.refetch()} /></div>
  setIdentityOwner(me.data.id)
  if (!me.data.workspace_mode) return <Onboarding me={me.data} />
  return <Shell me={me.data} />
}

const page = (el: React.ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>

const router = createBrowserRouter([
  { path: '/signin', element: <SignIn /> },
  {
    path: '/',
    element: <Gate />,
    children: [
      { index: true, element: <Home /> },
      { path: 'library', element: page(<Library />) },
      { path: 'library/:id', element: page(<AssetDetail />) },
      { path: 'matches', element: page(<Matches />) },
      { path: 'review', element: page(<Review />) },
      { path: 'action', element: page(<TakeAction />) },
      { path: 'cases', element: page(<Cases />) },
      { path: 'cases/:id', element: page(<CaseDetail />) },
      { path: 'scans', element: page(<Scans />) },
      { path: 'settings', element: page(<Settings />) },
      { path: '*', element: <div className="p-6 text-fg-2">This page doesn’t exist. <a className="text-accent-text" href="/">Go home</a></div> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastHost>
        <RouterProvider router={router} />
      </ToastHost>
    </QueryClientProvider>
  </StrictMode>,
)
