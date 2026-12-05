/**
 * Fluid simulation engine for the Cyber Brains hero.
 *
 * Adapted from Pavel Dobryakov's WebGL-Fluid-Simulation (MIT License) via the
 * Flowstate reference. Differences from the reference:
 *  - class with explicit start / pause / destroy lifecycle (no leaked loops/listeners/GL objects)
 *  - real, clamped delta time and a 60 fps cap (reference assumed a fixed 16 ms step)
 *  - ResizeObserver instead of reading clientWidth every frame
 *  - quality presets (desktop vs touch devices)
 *  - throws a clear Error when WebGL is unusable, so the caller can show a fallback
 *  - handles webglcontextlost
 */
import * as S from './shaders'

export type FluidQuality = 'high' | 'medium'

export interface FluidOptions {
  quality?: FluidQuality
  /** Called when the GPU context is lost; the simulation stops itself first. */
  onContextLost?: () => void
}

interface Preset {
  sim: number
  dye: number
  iterations: number
  shading: boolean
}

const PRESETS: Record<FluidQuality, Preset> = {
  high: { sim: 200, dye: 512, iterations: 20, shading: true },
  medium: { sim: 112, dye: 384, iterations: 12, shading: false },
}

const CFG = {
  DENSITY_DISSIPATION: 0.958,
  VELOCITY_DISSIPATION: 0.96,
  PRESSURE_DISSIPATION: 0.8,
  CURL: 42,
  SPLAT_RADIUS: 0.22,
}
const BACK_COLOR = [4 / 255, 5 / 255, 12 / 255] as const // #04050C
const ORBIT_RADIUS = 300
const ORBIT_SPEED = 0.026
const ORBIT_START_DELAY = 700
const FRAME_MS = 1000 / 60
const MAX_DT = 1 / 30

type GL = WebGL2RenderingContext
interface RGB { r: number; g: number; b: number }
interface Fmt { internalFormat: number; format: number }
interface Ext { rgba: Fmt; rg: Fmt; r: Fmt; type: number; linear: boolean }
interface FBO { texture: WebGLTexture; fbo: WebGLFramebuffer; width: number; height: number; attach(id: number): number }
interface DoubleFBO { read: FBO; write: FBO; swap(): void }

class Pointer {
  x = 0
  y = 0
  dx = 0
  dy = 0
  id = -1
  moved = false
  everMoved = false
  color: RGB = { r: 0, g: 0, b: 0 }
}

function hsvToRgb(h: number, s: number, v: number): RGB {
  const i = Math.floor(h * 6)
  const f = h * 6 - i
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  switch (i % 6) {
    case 0: return { r: v, g: t, b: p }
    case 1: return { r: q, g: v, b: p }
    case 2: return { r: p, g: v, b: t }
    case 3: return { r: p, g: q, b: v }
    case 4: return { r: t, g: p, b: v }
    default: return { r: v, g: p, b: q }
  }
}

/** Hues 0.50–0.92 = cyan → blue → violet → magenta, i.e. the Cyber Brains logo palette. */
function generateColor(): RGB {
  const c = hsvToRgb(0.5 + Math.random() * 0.42, 0.95, 1)
  return { r: c.r * 0.92, g: c.g * 0.92, b: c.b * 0.92 }
}

class Program {
  readonly uniforms: Record<string, WebGLUniformLocation | null> = {}
  readonly program: WebGLProgram
  constructor(private gl: GL, vs: WebGLShader, fs: WebGLShader) {
    const program = gl.createProgram()
    if (!program) throw new Error('createProgram failed')
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed')
    this.program = program
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(program, i)
      if (info) this.uniforms[info.name] = gl.getUniformLocation(program, info.name)
    }
  }
  bind() { this.gl.useProgram(this.program) }
}

export class FluidSimulation {
  private readonly gl: GL
  private readonly ext: Ext
  private readonly cfg: Preset
  private readonly programs: Record<'clear' | 'color' | 'display' | 'shading' | 'splat' | 'adv' | 'div' | 'curl' | 'vort' | 'press' | 'grad', Program>
  private readonly blit: (target: WebGLFramebuffer | null) => void
  private readonly pointers: Pointer[] = [new Pointer()]
  private readonly splatStack: number[] = []
  private readonly teardown: Array<() => void> = []
  private readonly resizeObserver: ResizeObserver | null
  private readonly engineStart = performance.now()

  private simW = 0; private simH = 0; private dyeW = 0; private dyeH = 0
  private density!: DoubleFBO
  private velocity!: DoubleFBO
  private pressure!: DoubleFBO
  private divergence!: FBO
  private curlFbo!: FBO

  private raf = 0
  private running = false
  private destroyed = false
  private needsResize = false
  private lastTime = 0
  private rect: DOMRect
  private lastColorChange = 0
  private orbitAngle = 0
  private vSeeded = false
  private vPrevX = 0
  private vPrevY = 0
  private vColor: RGB | null = null
  private lastVColor = 0

  constructor(private readonly canvas: HTMLCanvasElement, private readonly opts: FluidOptions = {}) {
    this.cfg = { ...PRESETS[opts.quality ?? 'high'] }
    canvas.width = Math.max(1, canvas.clientWidth)
    canvas.height = Math.max(1, canvas.clientHeight)
    this.rect = canvas.getBoundingClientRect()

    const { gl, ext } = this.createContext(canvas)
    this.gl = gl
    this.ext = ext
    if (!ext.linear) this.cfg.shading = false

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)
      if (!s) throw new Error('createShader failed')
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader compile failed')
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, S.baseVS)
    const P = (fs: string) => new Program(gl, vs, compile(gl.FRAGMENT_SHADER, fs))
    this.programs = {
      clear: P(S.clearFS), color: P(S.colorFS), display: P(S.displayFS), shading: P(S.shadingFS),
      splat: P(S.splatFS), adv: P(ext.linear ? S.advFS : S.advManualFS), div: P(S.divFS),
      curl: P(S.curlFS), vort: P(S.vortFS), press: P(S.pressFS), grad: P(S.gradFS),
    }

    // full-screen quad
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enableVertexAttribArray(0)
    this.blit = (target) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
    }

    this.initFramebuffers()
    this.multipleSplats(34)
    for (let i = 0; i < 8; i++) this.splatStack.push(10 + Math.floor(Math.random() * 10))

    this.bindEvents()
    this.resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { this.needsResize = true }) : null
    this.resizeObserver?.observe(canvas)
  }

  /* ------------------------------ public API ------------------------------ */

  start() {
    if (this.running || this.destroyed) return
    this.running = true
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.update)
  }

  pause() {
    this.running = false
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.pause()
    this.teardown.forEach((fn) => fn())
    this.teardown.length = 0
    this.resizeObserver?.disconnect()
    // Frees every texture/framebuffer/program belonging to this context at once.
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  /* ------------------------------ context ------------------------------ */

  private createContext(canvas: HTMLCanvasElement): { gl: GL; ext: Ext } {
    const params: WebGLContextAttributes = { alpha: true, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false }
    let gl = canvas.getContext('webgl2', params) as GL | null
    const isW2 = !!gl
    if (!gl) gl = (canvas.getContext('webgl', params) ?? canvas.getContext('experimental-webgl', params)) as unknown as GL | null
    if (!gl) throw new Error('WebGL is not available')

    let type: number
    let linear: boolean
    if (isW2) {
      gl.getExtension('EXT_color_buffer_float')
      linear = !!gl.getExtension('OES_texture_float_linear')
      type = gl.HALF_FLOAT
    } else {
      const half = gl.getExtension('OES_texture_half_float')
      if (!half) throw new Error('Half-float textures are not supported')
      linear = !!gl.getExtension('OES_texture_half_float_linear')
      type = half.HALF_FLOAT_OES
    }
    gl.clearColor(0, 0, 0, 1)

    const rgba = isW2 ? this.fmt(gl, gl.RGBA16F, gl.RGBA, type) : this.fmt(gl, gl.RGBA, gl.RGBA, type)
    const rg = isW2 ? this.fmt(gl, gl.RG16F, gl.RG, type) : rgba
    const r = isW2 ? this.fmt(gl, gl.R16F, gl.RED, type) : rgba
    if (!rgba || !rg || !r) throw new Error('Float render targets are not supported')

    gl.canvas.addEventListener('webglcontextlost', this.onContextLost as EventListener)
    this.teardown.push(() => canvas.removeEventListener('webglcontextlost', this.onContextLost as EventListener))
    return { gl, ext: { rgba, rg, r, type, linear } }
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    this.pause()
    this.opts.onContextLost?.()
  }

  private fmt(gl: GL, internal: number, format: number, type: number): Fmt | null {
    if (!this.supportsRT(gl, internal, format, type)) {
      if (internal === gl.R16F) return this.fmt(gl, gl.RG16F, gl.RG, type)
      if (internal === gl.RG16F) return this.fmt(gl, gl.RGBA16F, gl.RGBA, type)
      return null
    }
    return { internalFormat: internal, format }
  }

  private supportsRT(gl: GL, internal: number, format: number, type: number): boolean {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, type, null)
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.deleteFramebuffer(fbo)
    gl.deleteTexture(tex)
    return ok
  }

  /* ------------------------------ framebuffers ------------------------------ */

  private getRes(res: number) {
    const { gl } = this
    let ar = gl.drawingBufferWidth / gl.drawingBufferHeight
    if (ar < 1) ar = 1 / ar
    const max = Math.round(res * ar)
    const min = Math.round(res)
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { width: max, height: min } : { width: min, height: max }
  }

  private initFramebuffers() {
    const { gl, ext } = this
    const sr = this.getRes(this.cfg.sim)
    const dr = this.getRes(this.cfg.dye)
    this.simW = sr.width; this.simH = sr.height; this.dyeW = dr.width; this.dyeH = dr.height
    const filter = ext.linear ? gl.LINEAR : gl.NEAREST
    const { rgba, rg, r, type } = ext
    this.density = this.density
      ? this.resizeDouble(this.density, this.dyeW, this.dyeH, rgba, type, filter)
      : this.createDouble(this.dyeW, this.dyeH, rgba, type, filter)
    this.velocity = this.velocity
      ? this.resizeDouble(this.velocity, this.simW, this.simH, rg, type, filter)
      : this.createDouble(this.simW, this.simH, rg, type, filter)
    // Replacing these on resize: free the old ones so GPU memory does not grow.
    if (this.divergence) this.freeFBO(this.divergence)
    if (this.curlFbo) this.freeFBO(this.curlFbo)
    if (this.pressure) { this.freeFBO(this.pressure.read); this.freeFBO(this.pressure.write) }
    this.divergence = this.createFBO(this.simW, this.simH, r, type, gl.NEAREST)
    this.curlFbo = this.createFBO(this.simW, this.simH, r, type, gl.NEAREST)
    this.pressure = this.createDouble(this.simW, this.simH, r, type, gl.NEAREST)
  }

  private createFBO(w: number, h: number, f: Fmt, type: number, param: number): FBO {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0)
    const texture = gl.createTexture()
    const fbo = gl.createFramebuffer()
    if (!texture || !fbo) throw new Error('Could not allocate framebuffer')
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, f.internalFormat, w, h, 0, f.format, type, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { texture, fbo, width: w, height: h, attach: (id) => { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, texture); return id } }
  }

  private freeFBO(f: FBO) {
    this.gl.deleteFramebuffer(f.fbo)
    this.gl.deleteTexture(f.texture)
  }

  private createDouble(w: number, h: number, f: Fmt, type: number, param: number): DoubleFBO {
    let a = this.createFBO(w, h, f, type, param)
    let b = this.createFBO(w, h, f, type, param)
    return {
      get read() { return a }, set read(v) { a = v },
      get write() { return b }, set write(v) { b = v },
      swap() { const t = a; a = b; b = t },
    }
  }

  private resizeDouble(t: DoubleFBO, w: number, h: number, f: Fmt, type: number, param: number): DoubleFBO {
    const { gl, programs } = this
    const next = this.createFBO(w, h, f, type, param)
    programs.clear.bind()
    gl.uniform1i(programs.clear.uniforms.uTexture, t.read.attach(0))
    gl.uniform1f(programs.clear.uniforms.value, 1)
    this.blit(next.fbo)
    this.freeFBO(t.read)
    this.freeFBO(t.write)
    t.read = next
    t.write = this.createFBO(w, h, f, type, param)
    return t
  }

  /* ------------------------------ simulation ------------------------------ */

  private update = (now: number) => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.update)
    const elapsed = now - this.lastTime
    if (elapsed < FRAME_MS - 1) return // cap at ~60 fps on high-refresh displays
    const dt = Math.min(elapsed / 1000, MAX_DT)
    this.lastTime = now

    if (this.needsResize) this.applyResize()
    this.rect = this.canvas.getBoundingClientRect()
    this.driveVirtualPointer(now)
    this.input(now)
    this.step(dt)
    this.render()
  }

  private applyResize() {
    this.needsResize = false
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
      this.initFramebuffers()
    }
  }

  private driveVirtualPointer(now: number) {
    if (now - this.engineStart < ORBIT_START_DELAY) return
    const { canvas } = this
    const cx = canvas.width / 2
    const cy = canvas.height / 2
    const base = Math.min(ORBIT_RADIUS, canvas.width * 0.35, canvas.height * 0.35)
    const r = base * (0.72 + 0.28 * Math.sin(this.orbitAngle * 0.37))
    this.orbitAngle += ORBIT_SPEED
    const x = cx + Math.cos(this.orbitAngle) * r
    const y = cy + Math.sin(this.orbitAngle) * r
    if (!this.vSeeded) { this.vSeeded = true; this.vPrevX = x; this.vPrevY = y; return }
    if (!this.vColor || now - this.lastVColor > 120) {
      const c = generateColor()
      this.vColor = { r: c.r * 3.2, g: c.g * 3.2, b: c.b * 3.2 }
      this.lastVColor = now
    }
    const dx = (x - this.vPrevX) * 9
    const dy = (y - this.vPrevY) * 9
    this.vPrevX = x; this.vPrevY = y
    this.splat(x, y, dx, dy, this.vColor)
  }

  private input(now: number) {
    const n = this.splatStack.pop()
    if (n !== undefined) this.multipleSplats(n)
    for (const p of this.pointers) {
      if (p.moved) { this.splat(p.x, p.y, p.dx, p.dy, p.color); p.moved = false }
    }
    if (this.lastColorChange + 100 < now) {
      this.lastColorChange = now
      for (const p of this.pointers) p.color = generateColor()
    }
  }

  private step(dt: number) {
    const { gl, programs: p, ext, cfg } = this
    gl.disable(gl.BLEND)
    gl.viewport(0, 0, this.simW, this.simH)
    const ts: [number, number] = [1 / this.simW, 1 / this.simH]

    p.curl.bind()
    gl.uniform2f(p.curl.uniforms.texelSize, ts[0], ts[1])
    gl.uniform1i(p.curl.uniforms.uVelocity, this.velocity.read.attach(0))
    this.blit(this.curlFbo.fbo)

    p.vort.bind()
    gl.uniform2f(p.vort.uniforms.texelSize, ts[0], ts[1])
    gl.uniform1i(p.vort.uniforms.uVelocity, this.velocity.read.attach(0))
    gl.uniform1i(p.vort.uniforms.uCurl, this.curlFbo.attach(1))
    gl.uniform1f(p.vort.uniforms.curl, CFG.CURL)
    gl.uniform1f(p.vort.uniforms.dt, dt)
    this.blit(this.velocity.write.fbo)
    this.velocity.swap()

    p.div.bind()
    gl.uniform2f(p.div.uniforms.texelSize, ts[0], ts[1])
    gl.uniform1i(p.div.uniforms.uVelocity, this.velocity.read.attach(0))
    this.blit(this.divergence.fbo)

    p.clear.bind()
    gl.uniform1i(p.clear.uniforms.uTexture, this.pressure.read.attach(0))
    gl.uniform1f(p.clear.uniforms.value, CFG.PRESSURE_DISSIPATION)
    this.blit(this.pressure.write.fbo)
    this.pressure.swap()

    p.press.bind()
    gl.uniform2f(p.press.uniforms.texelSize, ts[0], ts[1])
    gl.uniform1i(p.press.uniforms.uDivergence, this.divergence.attach(0))
    for (let i = 0; i < cfg.iterations; i++) {
      gl.uniform1i(p.press.uniforms.uPressure, this.pressure.read.attach(1))
      this.blit(this.pressure.write.fbo)
      this.pressure.swap()
    }

    p.grad.bind()
    gl.uniform2f(p.grad.uniforms.texelSize, ts[0], ts[1])
    gl.uniform1i(p.grad.uniforms.uPressure, this.pressure.read.attach(0))
    gl.uniform1i(p.grad.uniforms.uVelocity, this.velocity.read.attach(1))
    this.blit(this.velocity.write.fbo)
    this.velocity.swap()

    p.adv.bind()
    gl.uniform2f(p.adv.uniforms.texelSize, ts[0], ts[1])
    if (!ext.linear) gl.uniform2f(p.adv.uniforms.dyeTexelSize, ts[0], ts[1])
    const vid = this.velocity.read.attach(0)
    gl.uniform1i(p.adv.uniforms.uVelocity, vid)
    gl.uniform1i(p.adv.uniforms.uSource, vid)
    gl.uniform1f(p.adv.uniforms.dt, dt)
    gl.uniform1f(p.adv.uniforms.dissipation, CFG.VELOCITY_DISSIPATION)
    this.blit(this.velocity.write.fbo)
    this.velocity.swap()

    gl.viewport(0, 0, this.dyeW, this.dyeH)
    if (!ext.linear) gl.uniform2f(p.adv.uniforms.dyeTexelSize, 1 / this.dyeW, 1 / this.dyeH)
    gl.uniform1i(p.adv.uniforms.uVelocity, this.velocity.read.attach(0))
    gl.uniform1i(p.adv.uniforms.uSource, this.density.read.attach(1))
    gl.uniform1f(p.adv.uniforms.dissipation, CFG.DENSITY_DISSIPATION)
    this.blit(this.density.write.fbo)
    this.density.swap()
  }

  private render() {
    const { gl, programs: p, cfg } = this
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.enable(gl.BLEND)
    const w = gl.drawingBufferWidth
    const h = gl.drawingBufferHeight
    gl.viewport(0, 0, w, h)
    p.color.bind()
    gl.uniform4f(p.color.uniforms.color, BACK_COLOR[0], BACK_COLOR[1], BACK_COLOR[2], 1)
    this.blit(null)
    const prog = cfg.shading ? p.shading : p.display
    prog.bind()
    if (cfg.shading) gl.uniform2f(prog.uniforms.texelSize, 1 / w, 1 / h)
    gl.uniform1i(prog.uniforms.uTexture, this.density.read.attach(0))
    this.blit(null)
  }

  private splat(x: number, y: number, dx: number, dy: number, color: RGB) {
    const { gl, programs: { splat }, canvas } = this
    gl.viewport(0, 0, this.simW, this.simH)
    splat.bind()
    gl.uniform1i(splat.uniforms.uTarget, this.velocity.read.attach(0))
    gl.uniform1f(splat.uniforms.aspectRatio, canvas.width / canvas.height)
    gl.uniform2f(splat.uniforms.point, x / canvas.width, 1 - y / canvas.height)
    gl.uniform3f(splat.uniforms.color, dx, -dy, 1)
    gl.uniform1f(splat.uniforms.radius, CFG.SPLAT_RADIUS / 100)
    this.blit(this.velocity.write.fbo)
    this.velocity.swap()
    gl.viewport(0, 0, this.dyeW, this.dyeH)
    gl.uniform1i(splat.uniforms.uTarget, this.density.read.attach(0))
    gl.uniform3f(splat.uniforms.color, color.r, color.g, color.b)
    this.blit(this.density.write.fbo)
    this.density.swap()
  }

  private multipleSplats(n: number) {
    const { canvas } = this
    for (let i = 0; i < n; i++) {
      const c = generateColor()
      const boosted = { r: c.r * 10, g: c.g * 10, b: c.b * 10 }
      this.splat(canvas.width * Math.random(), canvas.height * Math.random(), 1000 * (Math.random() - 0.5), 1000 * (Math.random() - 0.5), boosted)
    }
  }

  /* ------------------------------ input ------------------------------ */

  private pointerPos(cx: number, cy: number) {
    return { x: cx - this.rect.left, y: cy - this.rect.top }
  }

  private bindEvents() {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, o)
      this.teardown.push(() => window.removeEventListener(type, fn, o))
    }
    on('mousemove', (e) => {
      const { x, y } = this.pointerPos(e.clientX, e.clientY)
      const p = this.pointers[0]
      if (!p.everMoved) { p.everMoved = true; p.x = x; p.y = y; return }
      p.moved = true
      p.dx = (x - p.x) * 5
      p.dy = (y - p.y) * 5
      p.x = x; p.y = y
      p.color = generateColor()
    }, { passive: true })
    on('touchmove', (e) => {
      for (let i = 0; i < e.targetTouches.length; i++) {
        if (i >= this.pointers.length) this.pointers.push(new Pointer())
        const p = this.pointers[i]
        const { x, y } = this.pointerPos(e.targetTouches[i].clientX, e.targetTouches[i].clientY)
        p.moved = p.everMoved
        p.everMoved = true
        p.dx = (x - p.x) * 8
        p.dy = (y - p.y) * 8
        p.x = x; p.y = y
      }
    }, { passive: true })
    on('touchstart', (e) => {
      for (let i = 0; i < e.targetTouches.length; i++) {
        if (i >= this.pointers.length) this.pointers.push(new Pointer())
        const p = this.pointers[i]
        const { x, y } = this.pointerPos(e.targetTouches[i].clientX, e.targetTouches[i].clientY)
        p.id = e.targetTouches[i].identifier
        p.x = x; p.y = y
        p.color = generateColor()
      }
    }, { passive: true })
  }
}
