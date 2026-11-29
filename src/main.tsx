import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ChangeGame from './ChangeGame'
import { registerSW } from 'virtual:pwa-register'

// новая версия сайта подхватывается сама (страница перезагрузится один раз)
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChangeGame />
  </StrictMode>,
)
