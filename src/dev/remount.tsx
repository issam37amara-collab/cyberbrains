import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CyberBrainsLogo } from '../components/3d/CyberBrainsLogo'

/**
 * Dev-only harness (never imported by the app). Mounts/unmounts the real <CyberBrainsLogo/> under
 * React.StrictMode so qa/logo_glitch_tests.py can verify resource ownership across mount cycles.
 */
declare global { interface Window { __setShow: (v: boolean) => void } }

function Harness() {
  const [show, setShow] = useState(true)
  useEffect(() => { window.__setShow = setShow }, [])
  return (
    <div id="top" style={{ width: 420, height: 420, background: '#000' }}>
      {show && <CyberBrainsLogo className="w-full" />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
)
