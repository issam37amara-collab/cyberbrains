import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { MathUtils, PMREMGenerator } from 'three'
import type { PerspectiveCamera } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CyberBrainsModel } from './CyberBrainsModel'
import type { ModelBounds } from './CyberBrainsModel'

const FOV = 28
/** Breathing room around the model (also absorbs perspective growth while it turns). */
const MARGIN = 1.16

/* Lighting is tuned so the faces land on the authored material colours (checked by measuring renders). */
const ENV_INTENSITY = 0.52
const KEY_INTENSITY = 0.92
const RIM_INTENSITY = 0.3

export interface CyberBrainsSceneProps {
  /** true = render continuously; false = idle (off-screen / hidden tab). */
  active: boolean
  motion: 'sway' | 'still'
  pointerTilt: boolean
  /** upper bound for devicePixelRatio */
  maxDpr: number
  onReady: () => void
  /** The GPU dropped the WebGL context. The caller should show the static poster meanwhile. */
  onContextLost: () => void
  /** The browser gave the context back; three.js re-uploads everything on the next frame. */
  onContextRestored: () => void
}

/** Picks a camera distance so the whole model (any yaw) fits the canvas, whatever its aspect ratio. */
function CameraFit({ bounds }: { bounds: ModelBounds | null }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)

  useLayoutEffect(() => {
    if (!bounds) return
    const aspect = size.width / Math.max(size.height, 1)
    const t = Math.tan(MathUtils.degToRad(camera.fov) / 2)
    const forHeight = (bounds.halfHeight * MARGIN) / t
    const forWidth = (bounds.radius * MARGIN) / (t * aspect)
    const distance = Math.max(forHeight, forWidth)
    camera.position.set(0, 0, distance)
    camera.lookAt(0, 0, 0)
    // Depth range hugs the model (it never leaves a sphere of `radius` around the origin).
    // The default 0.1..50 wastes precision, which matters on 16-bit depth buffers (some mobile GPUs):
    // the two logo halves are only ~0.007 units apart in depth.
    const reach = Math.hypot(bounds.radius, bounds.halfHeight) * 1.15
    camera.near = Math.max(0.1, distance - reach)
    camera.far = distance + reach
    camera.updateProjectionMatrix()
    invalidate()
  }, [bounds, camera, size.width, size.height, invalidate])

  return null
}

/**
 * Image-based lighting generated in-browser (no HDR download, works offline).
 * The model's glossy dielectric materials need an environment to reflect.
 */
function ProceduralEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)

  // Layout effect: the environment is attached in the same commit as the model, before any frame.
  useLayoutEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = pmrem.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = intensity
    room.dispose()
    pmrem.dispose()
    invalidate()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene, intensity, invalidate])

  return null
}

export default function CyberBrainsScene({ active, motion, pointerTilt, maxDpr, onReady, onContextLost, onContextRestored }: CyberBrainsSceneProps) {
  const [bounds, setBounds] = useState<ModelBounds | null>(null)
  const onMeasured = useCallback((b: ModelBounds) => setBounds(b), [])

  // Context-loss listeners. Setup and teardown live in ONE effect keyed on the canvas element, so
  // React StrictMode's simulated unmount/remount re-attaches them (attaching in `onCreated` and
  // detaching in a mount-effect cleanup would silently drop them after the first dev remount).
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null)
  const invalidateRef = useRef<() => void>(() => {})
  const handlers = useRef({ onContextLost, onContextRestored })
  useEffect(() => { handlers.current = { onContextLost, onContextRestored } })
  useEffect(() => {
    if (!canvasEl) return
    // preventDefault is what allows the browser to restore the context later.
    const lost = (e: Event) => { e.preventDefault(); handlers.current.onContextLost() }
    const restored = () => { invalidateRef.current(); handlers.current.onContextRestored() }
    canvasEl.addEventListener('webglcontextlost', lost)
    canvasEl.addEventListener('webglcontextrestored', restored)
    return () => {
      canvasEl.removeEventListener('webglcontextlost', lost)
      canvasEl.removeEventListener('webglcontextrestored', restored)
    }
  }, [canvasEl])

  return (
    <Canvas
      // `flat` = no tone mapping, so the authored pink and blue are not shifted.
      flat
      frameloop={active ? 'always' : 'demand'}
      dpr={[1, maxDpr]}
      camera={{ fov: FOV, near: 0.1, far: 50, position: [0, 0, 8] }}
      gl={{ antialias: true, alpha: true, stencil: false, powerPreference: 'default' }}
      style={{ pointerEvents: 'none' }}
      onCreated={({ gl, invalidate }) => { invalidateRef.current = invalidate; setCanvasEl(gl.domElement) }}
    >
      <CameraFit bounds={bounds} />
      <ProceduralEnvironment intensity={ENV_INTENSITY} />
      <directionalLight position={[3, 4, 6]} intensity={KEY_INTENSITY} />
      <directionalLight position={[-5, 1, -3]} color="#f40f9d" intensity={RIM_INTENSITY} />
      <directionalLight position={[5, -1, -3]} color="#4281ec" intensity={RIM_INTENSITY} />
      <CyberBrainsModel motion={motion} pointerTilt={pointerTilt} onMeasured={onMeasured} onReady={onReady} />
    </Canvas>
  )
}
