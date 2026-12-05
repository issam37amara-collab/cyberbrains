import { createRoot } from 'react-dom/client'
import CyberBrainsScene from '../components/3d/CyberBrainsScene'

/**
 * Dev-only entry (never imported by the app, so never bundled).
 * Renders the real GLB in its rest pose on a transparent background so
 * tools/render-poster.py can export the static logo images.
 */
function Poster() {
  return (
    <div id="poster" style={{ width: 512, height: 512 }}>
      <CyberBrainsScene
        active={false}
        motion="still"
        pointerTilt={false}
        maxDpr={2}
        onReady={() => { document.body.dataset.ready = '1' }}
        onContextLost={() => { document.body.dataset.failed = '1' }}
        onContextRestored={() => {}}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Poster />)
