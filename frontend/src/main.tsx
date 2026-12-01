import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './styles/responsive.css'
import { travarScrollNumerico } from './utils/travarScrollNumerico'

travarScrollNumerico()

// dados de teste das telas, só no servidor de desenvolvimento (?data=pior)
if (import.meta.env.DEV) {
  const { ativarDadosDeTeste } = await import('./dev/piorCaso')
  ativarDadosDeTeste()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
