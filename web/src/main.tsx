import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerServiceWorker } from './push'

const DEMO = import.meta.env.VITE_DEMO === '1'

async function boot() {
  if (DEMO) (await import('./demo/mockApi')).installDemo() // 在线体验版：浏览器里模拟后端
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  if (import.meta.env.PROD && !DEMO) registerServiceWorker()
}
boot()
