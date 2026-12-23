import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Checks } from './Checks'

createRoot(document.getElementById('root')!).render(location.pathname === '/checks' ? <Checks /> : <App />)
