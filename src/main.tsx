import { LinkProvider, Toasty, TooltipProvider } from '@cloudflare/kumo'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { captureReferral } from './lib/referral'
import App from './App.tsx'
import { RouterLink } from './components/RouterLink.tsx'
import './index.css'
import { I18nProvider } from './i18n/index.tsx'
import { AuthProvider } from './lib/auth.tsx'
import { BackendGate, backendQueryCache, CrashBoundary } from './lib/backendStatus.tsx'

const queryClient = new QueryClient({
  queryCache: backendQueryCache,
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

captureReferral()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {/* Route Kumo links (Sidebar, LinkButton, Link) through React Router. */}
        <LinkProvider component={RouterLink}>
          <TooltipProvider>
            <Toasty>
              <I18nProvider>
                <AuthProvider>
                  <CrashBoundary>
                    <BackendGate>
                      <App />
                    </BackendGate>
                  </CrashBoundary>
                </AuthProvider>
              </I18nProvider>
            </Toasty>
          </TooltipProvider>
        </LinkProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
