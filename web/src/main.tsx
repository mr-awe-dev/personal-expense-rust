import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { RouterProvider } from 'react-router/dom'
import { AppProviders } from '~/app/providers'
import { router } from '~/app/router'
import '~/styles/index.css'

registerSW({ immediate: true })

const container = document.getElementById('root')
if (!container) throw new Error('Elemen #root tidak ditemukan')

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
)