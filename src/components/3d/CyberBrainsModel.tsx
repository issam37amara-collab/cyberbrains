import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Box3, MathUtils, Vector3 } from 'three'
import type { Group } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** Single source of truth for the asset. The GLB is fetched once and cached by useLoader. */
export const MODEL_URL = `${import.meta.env.BASE_URL}models/cyber-brains-logo.glb`

/**
 * The GLB, seen from its front (+Z), is the mirror image of the 2D logo used in Phase 1
 * (arms point left, ">" instead of "<"). It is shown exactly as authored. Set this to true to view
 * the model from behind, which reads "<" like the 2D mark (then re-run tools/render-poster.py).
 */
const SHOW_BACK_SIDE = false

/* ---- motion tuning (radians / seconds) ---- */
/** Resting pose. The static poster is rendered at exactly this pose. */
export const BASE_YAW = -0.3 + (SHOW_BACK_SIDE ? Math.PI : 0)
export const BASE_PITCH = 0.07
const SWAY_AMPLITUDE = 0.5 // ±~29° so the logo always stays readable
const SWAY_PERIOD = 16
const BOB = 0.025
const TILT_YAW = 0.3 // max extra yaw from the pointer
const TILT_PITCH = 0.18
const TARGET_HEIGHT = 2 // model is normalised to this height

export interface ModelBounds {
  /** half of the normalised model height */
  halfHeight: number
  /** radius of the horizontal bounding circle (covers every yaw angle) */
  radius: number
}

interface CyberBrainsModelProps {
  /** 'sway' = slow continuous motion, 'still' = rest pose only (used for the poster render). */
  motion: 'sway' | 'still'
  /** Gentle follow-the-cursor tilt. Only meaningful for fine pointers. */
  pointerTilt: boolean
  onMeasured: (bounds: ModelBounds) => void
  /** Called once the model has been mounted and a frame has been drawn. */
  onReady: () => void
}

/**
 * The supplied Cyber Brains GLB (CB_Dot_Blue, CB_Dot_Pink, CB_Logo_Blue, CB_Logo_Pink).
 * Geometry and materials are used exactly as authored: nothing is recoloured or replaced.
 * Must be rendered inside an R3F <Canvas>.
 *
 * RESOURCE OWNERSHIP (this is what fixes the StrictMode glitch):
 *  - useLoader owns the parsed GLTF in a module-level cache. It is loaded once and lives for the page.
 *    This component NEVER disposes it and NEVER clears that cache. In development, React StrictMode
 *    runs every effect cleanup once straight after mount; disposing/clearing there threw away data
 *    that was still in use, so the next render missed the cache, suspended and re-downloaded the
 *    GLB, in a loop (see the report). Cleanup of shared, cached data must not happen in an effect.
 *  - Each mount renders its own Object3D *clone* of the cached scene. Object3D.clone() shares the
 *    geometry and material objects by reference (no duplicated buffers or materials), but gives
 *    every mount its own transform and parent, so mounts can never fight over one scene node.
 *  - GPU copies of the geometry/materials belong to the WebGLRenderer. They are released when R3F
 *    disposes the renderer on <Canvas> unmount; a later mount simply re-uploads them.
 */
export function CyberBrainsModel({ motion, pointerTilt, onMeasured, onReady }: CyberBrainsModelProps) {
  const gltf = useLoader(GLTFLoader, MODEL_URL)
  const invalidate = useThree((s) => s.invalidate)
  const rig = useRef<Group>(null)
  const clock = useRef(0)
  const pointer = useRef({ x: 0, y: 0, cx: 0, cy: 0 })

  // Centre on the bounding box and normalise the size, so the rig rotates around the visual centre.
  // Own clone per mount: shares geometry + materials with the cached GLTF, does not duplicate them.
  const scene = useMemo(() => gltf.scene.clone(true), [gltf])

  const { offset, scale, bounds } = useMemo(() => {
    const box = new Box3().setFromObject(scene)
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const s = TARGET_HEIGHT / size.y
    return {
      offset: center.multiplyScalar(-1),
      scale: s,
      bounds: { halfHeight: TARGET_HEIGHT / 2, radius: (Math.hypot(size.x, size.z) / 2) * s } satisfies ModelBounds,
    }
  }, [scene])

  // Callbacks arrive from a parent that re-renders; read them through refs so these effects never re-fire.
  const cb = useRef({ onMeasured, onReady })
  useEffect(() => { cb.current = { onMeasured, onReady } })

  // Rest pose before the first frame so the model never shows at identity for a frame.
  useLayoutEffect(() => { rig.current?.rotation.set(BASE_PITCH, BASE_YAW, 0) }, [])

  useEffect(() => {
    cb.current.onMeasured(bounds)
    invalidate()
    // two frames: one for the camera fit, one so the first real image is on screen
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => cb.current.onReady()) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [bounds, invalidate])

  // Pointer tilt: one passive window listener, no per-frame raycasting.
  useEffect(() => {
    if (!pointerTilt || motion !== 'sway') return
    const p = pointer.current
    const onMove = (e: PointerEvent) => {
      p.x = MathUtils.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1)
      p.y = MathUtils.clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1)
    }
    const onLeave = () => { p.x = 0; p.y = 0 }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [pointerTilt, motion])

  useFrame((_, delta) => {
    const g = rig.current
    if (!g) return
    if (motion === 'still') {
      g.rotation.set(BASE_PITCH, BASE_YAW, 0)
      g.position.y = 0
      return
    }
    // Clamp delta so resuming after a pause (hidden tab / off-screen) never makes the model jump.
    // The same clamped step drives the sway AND the pointer easing (a raw delta snaps the tilt).
    const dt = Math.min(delta, 0.05)
    clock.current += dt
    const t = clock.current
    const p = pointer.current
    p.cx = MathUtils.damp(p.cx, p.x, 2.5, dt)
    p.cy = MathUtils.damp(p.cy, p.y, 2.5, dt)
    g.rotation.y = BASE_YAW + Math.sin((t * Math.PI * 2) / SWAY_PERIOD) * SWAY_AMPLITUDE + p.cx * TILT_YAW
    g.rotation.x = BASE_PITCH + p.cy * TILT_PITCH
    g.position.y = Math.sin(t * 0.9) * BOB
  })

  return (
    <group ref={rig} scale={scale}>
      <primitive object={scene} position={offset} />
    </group>
  )
}
