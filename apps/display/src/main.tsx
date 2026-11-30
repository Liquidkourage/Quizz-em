import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { PUBLIC_DISPLAY_CANON_FRAME } from './PublicDisplayCanonFrame.tsx'

const rootEl = document.getElementById('root')
if (!rootEl) {
  throw new Error('Missing #root container')
}
rootEl.dataset.displayBuild = __DISPLAY_BUILD_ID__

const root = createRoot(rootEl)
const page =
  window.name === PUBLIC_DISPLAY_CANON_FRAME
    ? import('./DisplayGate.tsx').then(({ default: DisplayGate }) => <DisplayGate />)
    : import('./PublicDisplayCanonFrame.tsx').then(({ PublicDisplayCanonFrame }) => <PublicDisplayCanonFrame />)

void page.then((child) => {
  root.render(<StrictMode>{child}</StrictMode>)
})
