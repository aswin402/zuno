import { useEffect, useRef } from 'react'
import { parseCssColorToRgb, type Rgb } from '@/lib/color'
import { readSpectrumData } from '@/lib/equalizer'
import { cn } from '@/lib/utils'
import { isDesktopTauriRuntime, isTauriRuntime, zunoApi, type AudioLevels } from '@/lib/zunoApi'
import type {
  ThemeMode,
  VisualizerColorId,
  VisualizerIntensityId,
  VisualizerStyleId,
} from '@/lib/appearance'

interface NowPlayingVisualizerProps {
  styleVariant: VisualizerStyleId
  colorMode: VisualizerColorId
  intensity: VisualizerIntensityId
  mode: ThemeMode
  isPlaying: boolean
  audioEl?: HTMLAudioElement | null
  /** Demo mode for Customize Studio previews (synthesizes lively musical groove). */
  demo?: boolean
  /** Incrementing counter that injects a crisp sub-bass kick pulse (used in Studio preview). */
  kickPulse?: number
  className?: string
}

interface PaletteRgb {
  primary: Rgb
  fg: Rgb
  bass: Rgb
  mid: Rgb
  treble: Rgb
}

interface ThinkingParticle {
  theta0: number
  phi0: number
  band: number
  speed: number
  stream: number
  sizeMul: number
}

const BANDS = 24
const WEB_FREQ_LEN = 64
const WEB_BIN_INDICES = Uint8Array.from({ length: BANDS }, (_, i) =>
  Math.min(
    WEB_FREQ_LEN - 1,
    Math.floor(Math.pow(i / (BANDS - 1), 1.45) * (WEB_FREQ_LEN - 2)) + 1,
  ),
)
const INTENSITY_GAIN: Record<VisualizerIntensityId, number> = {
  subtle: 0.68,
  balanced: 1.0,
  dynamic: 1.42,
}

// 4x4 ordered Bayer dithering matrix normalized to [0..1) for crisp 1-bit pixel & ASCII shading
const BAYER_4X4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
]
const ASCII_RAMP = ' .:-=+*#%@'

// Pre-computed golden-angle Fibonacci spherical particles for Thinking Orb (zero per-frame alloc)
const THINKING_COUNT = 260
const THINKING_PARTICLES: ThinkingParticle[] = Array.from({ length: THINKING_COUNT }, (_, i) => {
  const frac = (i + 0.5) / THINKING_COUNT
  const phi0 = Math.acos(1 - 2 * frac)
  const theta0 = Math.PI * (1 + Math.sqrt(5)) * i
  return {
    theta0,
    phi0,
    band: i % BANDS,
    speed: 0.55 + ((i * 37) % 100) / 110,
    stream: i % 3,
    sizeMul: 0.72 + ((i * 53) % 100) / 145,
  }
})

// Pre-computed Fibonacci dot lattice for tactile Ripple Dots orb
const RIPPLE_DOT_COUNT = 320
const RIPPLE_DOTS: { x: number; y: number; z: number; lat: number; lon: number; band: number }[] =
  Array.from({ length: RIPPLE_DOT_COUNT }, (_, i) => {
    const frac = (i + 0.5) / RIPPLE_DOT_COUNT
    const y = 1 - 2 * frac
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = Math.PI * (1 + Math.sqrt(5)) * i
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    return {
      x,
      y,
      z,
      lat: Math.asin(Math.max(-1, Math.min(1, y))),
      lon: Math.atan2(z, x),
      band: i % BANDS,
    }
  })

const NEON_STOPS_DARK: Rgb[] = [
  [34, 211, 238],  // electric cyan
  [168, 85, 247],  // vibrant violet
  [244, 63, 94],   // neon rose
  [52, 211, 153],  // emerald mint
]

const NEON_STOPS_LIGHT: Rgb[] = [
  [8, 145, 178],   // deep cyan
  [124, 58, 237],  // deep violet
  [225, 29, 72],   // crimson rose
  [5, 150, 105],   // deep emerald
]

function rgba(c: Rgb, a: number): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t))
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ]
}

function hslToRgb(hDeg: number, s: number, l: number): Rgb {
  const h = (((hDeg % 360) + 360) % 360) / 60
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs((h % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (h < 1) {
    r = c
    g = x
  } else if (h < 2) {
    r = x
    g = c
  } else if (h < 3) {
    g = c
    b = x
  } else if (h < 4) {
    g = x
    b = c
  } else if (h < 5) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }
  const m = l - c * 0.5
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function sampleStops(stops: Rgb[], u: number): Rgb {
  const wrapped = ((u % 1) + 1) % 1
  const scaled = wrapped * stops.length
  const i0 = Math.floor(scaled) % stops.length
  const i1 = (i0 + 1) % stops.length
  return mixRgb(stops[i0], stops[i1], scaled - Math.floor(scaled))
}

function hash2d(gx: number, gy: number): number {
  const n = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

function sdEllipse(px: number, py: number, rx: number, ry: number): number {
  const k0 = Math.hypot(px / rx, py / ry)
  if (k0 < 1e-6) return -Math.min(rx, ry)
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry))
  return (k0 * (k0 - 1)) / k1
}

function sdRoundBox(px: number, py: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(px) - bx
  const qy = Math.abs(py) - by
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

/** Exact Euclidean 2D signed distance field for a balanced heart centered in [-1, 1] (y down). */
function sdHeart(px: number, py: number): number {
  const hx = Math.abs(px) * 0.62
  const hy = 0.552 - py * 0.58
  if (hx + hy > 1.0) {
    return (Math.hypot(hx - 0.25, hy - 0.75) - Math.SQRT2 * 0.25) / 0.58
  }
  const m = 0.5 * Math.max(hx + hy, 0)
  const d1 = hx * hx + (hy - 1.0) * (hy - 1.0)
  const d2 = (hx - m) * (hx - m) + (hy - m) * (hy - m)
  return (Math.sqrt(Math.min(d1, d2)) * (hx >= hy ? 1 : -1)) / 0.58
}

/** Sculpted 2D outer silhouette SDF for a skull centered in [-1, 1] (y down). */
function sdSkullOuter(px: number, py: number, jawDrop: number): number {
  const ax = Math.abs(px)
  const cranium = sdEllipse(px, py + 0.26, 0.84, 0.64)
  const cheek = sdEllipse(ax - 0.52, py - 0.12, 0.32, 0.24)
  const jaw = sdRoundBox(px, py - (0.52 + jawDrop), 0.34, 0.22, 0.12)
  return smin(smin(cranium, cheek, 0.12), jaw, 0.13)
}

function readPalette(colorMode: VisualizerColorId, mode: ThemeMode): PaletteRgb {
  const cs = getComputedStyle(document.documentElement)
  const fallbackFg: Rgb = mode === 'light' ? [15, 15, 18] : [250, 250, 250]
  const primary = parseCssColorToRgb(cs.getPropertyValue('--primary'), fallbackFg)
  const fg = parseCssColorToRgb(cs.getPropertyValue('--foreground'), fallbackFg)

  if (colorMode === 'mono') {
    return {
      primary: fg,
      fg,
      bass: fg,
      mid: mixRgb(fg, primary, 0.2),
      treble: fg,
    }
  }

  if (colorMode === 'rgb') {
    const l = mode === 'light' ? 0.46 : 0.62
    return {
      primary: hslToRgb(210, 0.94, l),
      fg,
      bass: hslToRgb(340, 0.94, l),
      mid: hslToRgb(205, 0.94, l),
      treble: hslToRgb(145, 0.92, l),
    }
  }

  if (colorMode === 'neon') {
    const stops = mode === 'light' ? NEON_STOPS_LIGHT : NEON_STOPS_DARK
    return {
      primary: stops[0],
      fg,
      bass: stops[2],
      mid: stops[1],
      treble: stops[0],
    }
  }

  if (colorMode === 'spectrum') {
    return mode === 'light'
      ? {
          primary,
          fg,
          bass: [234, 88, 41],
          mid: [99, 102, 241],
          treble: [14, 165, 233],
        }
      : {
          primary,
          fg,
          bass: [249, 115, 22],
          mid: [129, 140, 248],
          treble: [56, 189, 248],
        }
  }

  return {
    primary,
    fg,
    bass: primary,
    mid: mixRgb(primary, fg, 0.35),
    treble: mixRgb(primary, fg, 0.65),
  }
}

/** Synthesizes a musical beat + vocal + shimmer groove for Studio preview or web fallback. */
function synthGroove(
  tSec: number,
  outBands: Float32Array,
): {
  bass: number
  mid: number
  treble: number
  energy: number
} {
  const beatPhase = (tSec * (118 / 60)) % 1
  const kick = Math.pow(Math.max(0, 1 - beatPhase * 3.4), 2.2)
  const offBeat = Math.pow(Math.max(0, 1 - ((beatPhase + 0.5) % 1) * 4.5), 2.5) * 0.45
  const bass = Math.min(1, 0.22 + kick * 0.68 + offBeat * 0.22)
  const mid = Math.min(
    1,
    0.2 +
      0.26 * (0.5 + 0.5 * Math.sin(tSec * 2.7)) +
      0.16 * (0.5 + 0.5 * Math.sin(tSec * 5.9 + 1.1)),
  )
  const treble = Math.min(
    1,
    0.14 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 8.3 + 0.4)) + offBeat * 0.32,
  )

  for (let i = 0; i < BANDS; i++) {
    const f = i / (BANDS - 1)
    const wave =
      0.5 +
      0.5 * Math.sin(tSec * (3.2 + i * 0.45) + i * 0.72) * Math.cos(tSec * 1.4 - i * 0.35)
    const lowW = Math.max(0, 1 - f * 2.4)
    const midW = Math.max(0, 1 - Math.abs(f - 0.48) * 2.6)
    const hiW = Math.max(0, (f - 0.52) * 2.1)
    outBands[i] = Math.min(
      1,
      lowW * bass * 0.95 + midW * mid * 0.9 + hiW * treble * 0.85 + wave * 0.14,
    )
  }

  return {
    bass,
    mid,
    treble,
    energy: Math.min(1, bass * 0.45 + mid * 0.35 + treble * 0.2),
  }
}

/**
 * Real-time audio-reactive Now Playing visualizer.
 *
 * - Native (Tauri Desktop & Android): reads live 1024-pt Rust FFT telemetry (`zunoApi.audioLevels()`).
 * - Web browser: reads real Web Audio `AnalyserNode` spectrum (`readSpectrumData`).
 * - Supports 10 pixel, ASCII, and spectrum styles: Dither Orb, Dither Heart, Dither Skull
 *   (1-bit Bayer 4x4 square-pixel 3D silhouettes), Thinking Orb (ASCII 3D orbital currents),
 *   Ripple Dots (ASCII 3D sphere fabric ripples), ASCII Orb, Pixel Matrix, ASCII Wave,
 *   Wave Bars, and Bass Ring — all with Theme, RGB, Neon, Spectrum, and Mono color modes.
 */
export function NowPlayingVisualizer({
  styleVariant,
  colorMode,
  intensity,
  mode,
  isPlaying,
  audioEl = null,
  demo = false,
  kickPulse = 0,
  className,
}: NowPlayingVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isPlayingRef = useRef(isPlaying)
  const kickBoostRef = useRef(0)
  const wakeRef = useRef<(() => void) | null>(null)

  isPlayingRef.current = isPlaying

  useEffect(() => {
    wakeRef.current?.()
  }, [isPlaying])

  useEffect(() => {
    if (kickPulse > 0) {
      kickBoostRef.current = 1.0
      wakeRef.current?.()
    }
  }, [kickPulse])

  useEffect(() => {
    if (styleVariant === 'none') return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let pollTimer: number | undefined
    let disposed = false
    let pollInFlightSince = 0
    let pollSeq = 0
    let lastNativeSampleMs = 0
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = 320
    let height = 160

    let palette = readPalette(colorMode, mode)
    const gain = INTENSITY_GAIN[intensity]
    const isNative = !demo && isTauriRuntime()
    const isMultiColor = colorMode === 'rgb' || colorMode === 'neon' || colorMode === 'spectrum'
    const TAU = Math.PI * 2

    const targetBands = new Float32Array(BANDS)
    const smoothBands = new Float32Array(BANDS)
    const peaks = new Float32Array(64)
    const webFreqBuf = new Uint8Array(new ArrayBuffer(64))
    let targetBass = 0
    let targetMid = 0
    let targetTreble = 0
    let targetEnergy = 0
    let sBass = 0
    let sMid = 0
    let sTreble = 0
    let sEnergy = 0
    // Rolling loudness baseline & transient beat onset detector so orbs punch with every kick/drop
    let bassAvg = 0
    let midAvg = 0
    let beatPulse = 0
    let activity = isPlayingRef.current ? 1 : 0
    // Bounded exact-period phase accumulators (never grow unbounded or drift over long playback!)
    let orbitPhase = 0.6
    let wavePhase = 0.6
    let rippleWavePhase = 0
    let colorPhase = 0
    let sparkAccum = 0
    let lastTs = performance.now()
    let hasNativeSignal = false

    const sampleColorAt = (u: number, cPhase: number): Rgb => {
      const wrapped = ((u % 1) + 1) % 1
      if (colorMode === 'rgb') {
        const l = mode === 'light' ? 0.45 : 0.62
        return hslToRgb((wrapped + cPhase) * 360, 0.94, l)
      }
      if (colorMode === 'neon') {
        const stops = mode === 'light' ? NEON_STOPS_LIGHT : NEON_STOPS_DARK
        return sampleStops(stops, wrapped + cPhase)
      }
      if (colorMode === 'spectrum') {
        if (wrapped < 0.5) {
          return mixRgb(palette.bass, palette.mid, wrapped * 2)
        }
        return mixRgb(palette.mid, palette.treble, (wrapped - 0.5) * 2)
      }
      if (colorMode === 'mono') {
        return palette.fg
      }
      return wrapped < 0.5
        ? mixRgb(palette.bass, palette.mid, wrapped * 2)
        : mixRgb(palette.mid, palette.treble, (wrapped - 0.5) * 2)
    }

    const updateDynamicPalette = (cPhase: number) => {
      if (colorMode === 'rgb') {
        const baseHue = cPhase * 360
        const l = mode === 'light' ? 0.45 : 0.62
        palette.bass = hslToRgb(baseHue, 0.94, l)
        palette.mid = hslToRgb(baseHue + 120, 0.94, l)
        palette.treble = hslToRgb(baseHue + 240, 0.94, l)
        palette.primary = hslToRgb(baseHue + 60, 0.95, l)
      } else if (colorMode === 'neon') {
        const stops = mode === 'light' ? NEON_STOPS_LIGHT : NEON_STOPS_DARK
        palette.bass = sampleStops(stops, 0.5 + cPhase)
        palette.mid = sampleStops(stops, 0.25 + cPhase)
        palette.treble = sampleStops(stops, 0.0 + cPhase)
        palette.primary = sampleStops(stops, 0.75 + cPhase)
      }
    }

    const applyNativeLevels = (lvl: AudioLevels | null) => {
      if (!lvl) return
      lastNativeSampleMs = performance.now()
      const len = Math.min(BANDS, lvl.bands.length)
      for (let i = 0; i < len; i++) {
        const v = lvl.bands[i]
        targetBands[i] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0
      }
      targetBass = Number.isFinite(lvl.bass) ? Math.max(0, Math.min(1, lvl.bass)) : 0
      targetMid = Number.isFinite(lvl.mid) ? Math.max(0, Math.min(1, lvl.mid)) : 0
      targetTreble = Number.isFinite(lvl.treble) ? Math.max(0, Math.min(1, lvl.treble)) : 0
      targetEnergy = Number.isFinite(lvl.energy) ? Math.max(0, Math.min(1, lvl.energy)) : 0
      if (targetEnergy > 0.005 || targetBass > 0.005) {
        hasNativeSignal = true
      }
    }

    const startPollingIfNeeded = () => {
      if (!isNative || pollTimer !== undefined || !isPlayingRef.current || document.hidden) return
      // On Android WebView, 75ms polling (smoothly interpolated to 60fps by lerpAR) keeps beat
      // response snappy without saturating the JNI bridge during touch controls.
      const intervalMs = isDesktopTauriRuntime() ? 33 : 75
      const poll = () => {
        if (disposed || document.hidden || !isPlayingRef.current) return
        const now = performance.now()
        // Auto-recover if a WebView IPC invoke ever stalls or drops (>900ms) so polling NEVER freezes
        if (pollInFlightSince > 0 && now - pollInFlightSince < 900) return
        pollInFlightSince = now
        const mySeq = ++pollSeq
        zunoApi
          .audioLevels()
          .then((lvl) => {
            if (!disposed && isPlayingRef.current && mySeq === pollSeq) {
              applyNativeLevels(lvl)
            }
          })
          .finally(() => {
            if (mySeq === pollSeq) {
              pollInFlightSince = 0
            }
          })
      }
      poll()
      pollTimer = window.setInterval(poll, intervalMs)
    }

    const stopPolling = () => {
      pollInFlightSince = 0
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer)
        pollTimer = undefined
      }
    }

    /**
     * 1. Dither Orb (inspired by @chatcn-pro/dither-orb):
     * Crisp 1-bit ordered Bayer 4x4 square-pixel sphere with dense top-left lit cluster,
     * diagonal 50% checkerboard transition, and dispersing single pixels peeling off
     * the shadow edge in rhythm with bass and beat onsets.
     */
    const drawDitherOrb = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const cell = Math.max(3, Math.min(6, Math.round(minDim / 52)))
      const pix = Math.max(2, cell - (cell >= 5 ? 1 : 0))
      const reactivePulse = Math.min(1, sBass * 0.72 + beatPulse * 0.65)
      const sphereR = Math.min(
        minDim * 0.43,
        minDim * (0.295 + reactivePulse * 0.105 * gain),
      )
      const presence = 0.72 + activity * 0.28

      // Orbiting upper-left key light using exact-wrapped orbitPhase (zero long-session drift)
      const lxRaw = -0.56 + Math.cos(orbitPhase) * 0.24
      const lyRaw = -0.5 + Math.sin(orbitPhase) * 0.22
      const lzRaw = 0.72
      const lLen = Math.hypot(lxRaw, lyRaw, lzRaw)
      const lx = lxRaw / lLen
      const ly = lyRaw / lLen
      const lz = lzRaw / lLen

      const halfGrid = Math.ceil((sphereR * 1.32) / cell)
      const snapCx = Math.round(cx)
      const snapCy = Math.round(cy)
      const monoColor = colorMode === 'mono' ? palette.fg : palette.primary
      const sparkFrame = Math.floor(sparkAccum) % 4096

      for (let gy = -halfGrid; gy <= halfGrid; gy++) {
        const nyBase = (gy * cell) / sphereR
        const ny2 = nyBase * nyBase
        if (ny2 > 1.72) continue

        for (let gx = -halfGrid; gx <= halfGrid; gx++) {
          const nxBase = (gx * cell) / sphereR
          const r2 = nxBase * nxBase + ny2
          const ang = Math.atan2(nyBase, nxBase)
          const bIdx = Math.floor((((ang + Math.PI) / TAU) % 1) * BANDS) % BANDS
          const band = smoothBands[bIdx] * gain

          // Audio-locked silhouette lobes (calm & round when quiet, lively harmonic flex on beats)
          const edgeR =
            1 +
            Math.sin(ang * 2 + wavePhase) * (0.025 + (sEnergy * 0.055 + beatPulse * 0.05) * activity) +
            Math.cos(ang * 3 - wavePhase * 2) * (0.015 + band * 0.14 * activity)
          const edgeR2 = edgeR * edgeR

          const bx = ((gx % 4) + 4) % 4
          const by = ((gy % 4) + 4) % 4
          const bayer = BAYER_4X4[by * 4 + bx]

          const px = snapCx + gx * cell - Math.floor(pix * 0.5)
          const py = snapCy + gy * cell - Math.floor(pix * 0.5)

          if (r2 <= edgeR2) {
            const normR2 = Math.min(0.999, r2 / edgeR2)
            const nz = Math.sqrt(Math.max(0, 1 - normR2))
            const nx = nxBase / edgeR
            const ny = nyBase / edgeR

            // Crisp diagonal diffuse + audio-reactive surface wave across the sphere
            const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz)
            const wave =
              Math.sin(nx * 5.0 + ny * 3.8 + wavePhase * 2) *
              (0.03 + activity * (band * 0.18 + beatPulse * 0.12))
            const lum = Math.max(
              0,
              Math.min(1, 0.08 + Math.pow(ndotl, 0.85) * 0.84 + wave + reactivePulse * 0.14 * gain),
            )

            if (lum > bayer) {
              if (isMultiColor) {
                const u = (nx * 0.32 + ny * 0.28 + 0.5 + 1) % 1
                const col =
                  lum > 0.84
                    ? mixRgb(sampleColorAt(u, cPhase), palette.fg, 0.35)
                    : sampleColorAt(u, cPhase)
                ctx.fillStyle = rgba(col, presence)
              } else {
                ctx.fillStyle = rgba(monoColor, presence)
              }
              ctx.fillRect(px, py, pix, pix)
            }
          } else {
            // Iconic dispersing single square pixels peeling off the shadow rim in sync with beats
            const dist = Math.sqrt(r2) / edgeR
            const maxDisp = 1.18 + reactivePulse * 0.18 * gain
            if (dist > maxDisp) continue
            const shadowSide = -(nxBase * lx + nyBase * ly)
            if (shadowSide < -0.1) continue
            const falloff = Math.max(0, 1 - (dist - 1) / Math.max(0.12, maxDisp - 1))
            const spark = hash2d(gx + sparkFrame, gy)
            const driftMask =
              Math.sin(gx * 0.7 - wavePhase) * Math.cos(gy * 0.7 - wavePhase) * 0.5 + 0.5
            const prob =
              falloff *
              falloff *
              (0.22 + shadowSide * 0.45) *
              (0.32 + sEnergy * 0.6 + beatPulse * 0.7)
            if (spark * 0.65 + driftMask * 0.35 < prob && bayer < 0.65) {
              const col = isMultiColor
                ? sampleColorAt((nxBase * 0.3 + nyBase * 0.3 + 1) % 1, cPhase)
                : monoColor
              ctx.fillStyle = rgba(col, presence * (0.55 + falloff * 0.45))
              ctx.fillRect(px, py, pix, pix)
            }
          }
        }
      }
    }

    /**
     * 1b. Dither Heart:
     * 1-bit Bayer 4x4 square-pixel 3D heart silhouette using the exact same top-left lighting,
     * diagonal checkerboard shading, heartbeat bass expansion, and dispersing shadow pixels.
     */
    const drawDitherHeart = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const cell = Math.max(3, Math.min(6, Math.round(minDim / 52)))
      const pix = Math.max(2, cell - (cell >= 5 ? 1 : 0))
      const reactivePulse = Math.min(1, sBass * 0.72 + beatPulse * 0.78)
      const scaleR = Math.min(
        minDim * 0.44,
        minDim * (0.31 + reactivePulse * 0.105 * gain),
      )
      const presence = 0.72 + activity * 0.28

      const lxRaw = -0.48 + Math.cos(orbitPhase) * 0.22
      const lyRaw = -0.46 + Math.sin(orbitPhase) * 0.2
      const lzRaw = 0.78
      const lLen = Math.hypot(lxRaw, lyRaw, lzRaw)
      const lx = lxRaw / lLen
      const ly = lyRaw / lLen
      const lz = lzRaw / lLen

      const halfGrid = Math.ceil((scaleR * 1.32) / cell)
      const snapCx = Math.round(cx)
      const snapCy = Math.round(cy)
      const monoColor = colorMode === 'mono' ? palette.fg : palette.primary
      const sparkFrame = Math.floor(sparkAccum) % 4096
      const eps = 0.035

      const heartZ = (x: number, y: number): number => {
        const d = sdHeart(x, y)
        if (d >= 0) return 0
        const t = Math.min(1, -d / 0.62)
        return Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
      }

      for (let gy = -halfGrid; gy <= halfGrid; gy++) {
        const nyBase = (gy * cell) / scaleR
        if (nyBase < -1.32 || nyBase > 1.32) continue

        for (let gx = -halfGrid; gx <= halfGrid; gx++) {
          const nxBase = (gx * cell) / scaleR
          if (nxBase < -1.32 || nxBase > 1.32) continue

          const ang = Math.atan2(nyBase, nxBase)
          const bIdx = Math.floor((((ang + Math.PI) / TAU) % 1) * BANDS) % BANDS
          const band = smoothBands[bIdx] * gain

          // Subtle audio-locked contour flex while preserving the crisp iconic heart silhouette
          const flex =
            activity *
            (band * 0.055 +
              beatPulse * 0.032 +
              Math.sin(ang * 3 + wavePhase) * (0.012 + sEnergy * 0.02))
          const sd = sdHeart(nxBase, nyBase) - flex

          const bx = ((gx % 4) + 4) % 4
          const by = ((gy % 4) + 4) % 4
          const bayer = BAYER_4X4[by * 4 + bx]

          const px = snapCx + gx * cell - Math.floor(pix * 0.5)
          const py = snapCy + gy * cell - Math.floor(pix * 0.5)

          if (sd <= 0) {
            const dzdx = (heartZ(nxBase + eps, nyBase) - heartZ(nxBase - eps, nyBase)) / (2 * eps)
            const dzdy = (heartZ(nxBase, nyBase + eps) - heartZ(nxBase, nyBase - eps)) / (2 * eps)
            const nLen = Math.hypot(-dzdx, -dzdy, 1.15)
            const nx = -dzdx / nLen
            const ny = -dzdy / nLen
            const nz = 1.15 / nLen

            const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz)
            const wave =
              Math.sin(nxBase * 5.0 + nyBase * 3.8 + wavePhase * 2) *
              (0.03 + activity * (band * 0.18 + beatPulse * 0.14))
            const lum = Math.max(
              0,
              Math.min(1, 0.14 + Math.pow(ndotl, 0.85) * 0.8 + wave + reactivePulse * 0.15 * gain),
            )

            if (lum > bayer) {
              if (isMultiColor) {
                const u = (nxBase * 0.32 + nyBase * 0.28 + 0.5 + 1) % 1
                const col =
                  lum > 0.84
                    ? mixRgb(sampleColorAt(u, cPhase), palette.fg, 0.35)
                    : sampleColorAt(u, cPhase)
                ctx.fillStyle = rgba(col, presence)
              } else {
                ctx.fillStyle = rgba(monoColor, presence)
              }
              ctx.fillRect(px, py, pix, pix)
            }
          } else {
            const maxDisp = 0.2 + reactivePulse * 0.2 * gain
            if (sd > maxDisp) continue
            const shadowSide = -(nxBase * lx + nyBase * ly)
            if (shadowSide < -0.1) continue
            const falloff = Math.max(0, 1 - sd / Math.max(0.12, maxDisp))
            const spark = hash2d(gx + sparkFrame, gy)
            const driftMask =
              Math.sin(gx * 0.7 - wavePhase) * Math.cos(gy * 0.7 - wavePhase) * 0.5 + 0.5
            const prob =
              falloff *
              falloff *
              (0.22 + shadowSide * 0.45) *
              (0.32 + sEnergy * 0.6 + beatPulse * 0.75)
            if (spark * 0.65 + driftMask * 0.35 < prob && bayer < 0.65) {
              const col = isMultiColor
                ? sampleColorAt((nxBase * 0.3 + nyBase * 0.3 + 1) % 1, cPhase)
                : monoColor
              ctx.fillStyle = rgba(col, presence * (0.55 + falloff * 0.45))
              ctx.fillRect(px, py, pix, pix)
            }
          }
        }
      }
    }

    /**
     * 1c. Dither Skull:
     * 1-bit Bayer 4x4 square-pixel 3D skull with sculpted cranium, cheekbones, carved eye sockets
     * (with subtle beat-kick glint), nasal cavity, bass-reactive jaw/teeth notches, and dispersing
     * shadow-rim pixels matching Dither Orb's iconic monochrome/RGB pixel aesthetic.
     */
    const drawDitherSkull = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const cell = Math.max(3, Math.min(6, Math.round(minDim / 52)))
      const pix = Math.max(2, cell - (cell >= 5 ? 1 : 0))
      const reactivePulse = Math.min(1, sBass * 0.72 + beatPulse * 0.68)
      const scaleR = Math.min(
        minDim * 0.44,
        minDim * (0.325 + reactivePulse * 0.085 * gain),
      )
      const jawDrop = (sBass * 0.042 + beatPulse * 0.068) * gain * activity
      const presence = 0.72 + activity * 0.28

      const lxRaw = -0.38 + Math.cos(orbitPhase) * 0.2
      const lyRaw = -0.4 + Math.sin(orbitPhase) * 0.18
      const lzRaw = 0.84
      const lLen = Math.hypot(lxRaw, lyRaw, lzRaw)
      const lx = lxRaw / lLen
      const ly = lyRaw / lLen
      const lz = lzRaw / lLen

      const halfGrid = Math.ceil((scaleR * 1.32) / cell)
      const snapCx = Math.round(cx)
      const snapCy = Math.round(cy)
      const monoColor = colorMode === 'mono' ? palette.fg : palette.primary
      const sparkFrame = Math.floor(sparkAccum) % 4096
      const eps = 0.035
      // Guarantee every tooth gap & beat-eye glint stays at least ~1 crisp pixel wide at any size
      const slitHalf = Math.max(0.042, (cell * 0.58) / scaleR)
      const glintR = Math.max(0.048, (cell * 0.7) / scaleR)

      const skullZ = (x: number, y: number): number => {
        const d = sdSkullOuter(x, y, jawDrop)
        if (d >= 0) return 0
        const t = Math.min(1, -d / 0.58)
        return Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
      }

      for (let gy = -halfGrid; gy <= halfGrid; gy++) {
        const nyBase = (gy * cell) / scaleR
        if (nyBase < -1.26 || nyBase > 1.28) continue

        for (let gx = -halfGrid; gx <= halfGrid; gx++) {
          const nxBase = (gx * cell) / scaleR
          if (nxBase < -1.24 || nxBase > 1.24) continue

          const ang = Math.atan2(nyBase, nxBase)
          const bIdx = Math.floor((((ang + Math.PI) / TAU) % 1) * BANDS) % BANDS
          const band = smoothBands[bIdx] * gain

          const flex =
            activity *
            (band * 0.036 + Math.sin(ang * 3 + wavePhase) * (0.008 + sEnergy * 0.015))
          const sd = sdSkullOuter(nxBase, nyBase, jawDrop) - flex

          const bx = ((gx % 4) + 4) % 4
          const by = ((gy % 4) + 4) % 4
          const bayer = BAYER_4X4[by * 4 + bx]

          const px = snapCx + gx * cell - Math.floor(pix * 0.5)
          const py = snapCy + gy * cell - Math.floor(pix * 0.5)

          if (sd <= 0) {
            const ax = Math.abs(nxBase)

            // Carved eye sockets (slightly angled outward for classic anatomical silhouette)
            const ex = ax - 0.33
            const ey = nyBase + 0.01
            const rxE = ex * 0.99 - ey * 0.12
            const ryE = ex * 0.12 + ey * 0.99
            const eyeSdf = sdEllipse(rxE, ryE, 0.2, 0.175)

            if (eyeSdf < 0) {
              // Subtle beat-kick pinpoint eye glint on heavy bass drops
              if (beatPulse > 0.32 && Math.hypot(ex, ey) < glintR) {
                const col = isMultiColor
                  ? sampleColorAt((0.5 + cPhase) % 1, cPhase)
                  : monoColor
                ctx.fillStyle = rgba(col, presence)
                ctx.fillRect(px, py, pix, pix)
              }
              continue
            }

            // Carved inverted-heart nasal cavity
            const noseTop = sdEllipse(ax, nyBase - 0.25, 0.076, 0.095)
            const noseLobe = Math.hypot(ax - 0.042, nyBase - 0.3) - 0.048
            const noseSdf = Math.min(noseTop, noseLobe)
            if (noseSdf < 0) continue

            // Carved vertical teeth notches forming 4 bold skull teeth along the lower jaw
            if (nyBase >= 0.55 + jawDrop) {
              const inToothSlit = ax < slitHalf || Math.abs(ax - 0.21) < slitHalf
              if (inToothSlit) continue
            }

            const dzdx = (skullZ(nxBase + eps, nyBase) - skullZ(nxBase - eps, nyBase)) / (2 * eps)
            const dzdy = (skullZ(nxBase, nyBase + eps) - skullZ(nxBase, nyBase - eps)) / (2 * eps)
            const nLen = Math.hypot(-dzdx, -dzdy, 1.15)
            const nx = -dzdx / nLen
            const ny = -dzdy / nLen
            const nz = 1.15 / nLen

            const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz)
            // Subtle bony rim lift around eye sockets, nose & jaw teeth so features stay sharp
            const socketRim =
              (eyeSdf < 0.11 ? 0.24 : 0) +
              (noseSdf < 0.07 ? 0.16 : 0) +
              (nyBase > 0.5 + jawDrop ? 0.26 : 0)
            const wave =
              Math.sin(nxBase * 5.0 + nyBase * 3.8 + wavePhase * 2) *
              (0.028 + activity * (band * 0.16 + beatPulse * 0.12))
            const lum = Math.max(
              0,
              Math.min(
                1,
                0.14 + Math.pow(ndotl, 0.85) * 0.78 + socketRim + wave + reactivePulse * 0.14 * gain,
              ),
            )

            if (lum > bayer) {
              if (isMultiColor) {
                const u = (nxBase * 0.32 + nyBase * 0.28 + 0.5 + 1) % 1
                const col =
                  lum > 0.84
                    ? mixRgb(sampleColorAt(u, cPhase), palette.fg, 0.35)
                    : sampleColorAt(u, cPhase)
                ctx.fillStyle = rgba(col, presence)
              } else {
                ctx.fillStyle = rgba(monoColor, presence)
              }
              ctx.fillRect(px, py, pix, pix)
            }
          } else {
            const maxDisp = 0.2 + reactivePulse * 0.18 * gain
            if (sd > maxDisp) continue
            const shadowSide = -(nxBase * lx + nyBase * ly)
            if (shadowSide < -0.1) continue
            const falloff = Math.max(0, 1 - sd / Math.max(0.12, maxDisp))
            const spark = hash2d(gx + sparkFrame, gy)
            const driftMask =
              Math.sin(gx * 0.7 - wavePhase) * Math.cos(gy * 0.7 - wavePhase) * 0.5 + 0.5
            const prob =
              falloff *
              falloff *
              (0.22 + shadowSide * 0.45) *
              (0.32 + sEnergy * 0.6 + beatPulse * 0.7)
            if (spark * 0.65 + driftMask * 0.35 < prob && bayer < 0.65) {
              const col = isMultiColor
                ? sampleColorAt((nxBase * 0.3 + nyBase * 0.3 + 1) % 1, cPhase)
                : monoColor
              ctx.fillStyle = rgba(col, presence * (0.55 + falloff * 0.45))
              ctx.fillRect(px, py, pix, pix)
            }
          }
        }
      }
    }

    /**
     * 2. Thinking Orb (ASCII edition — inspired by 21st.dev/r/adrielzimbril/thinking-orb):
     * 260 crisp monospace ASCII particles weaving along 3 coherent 3D cognitive orbital
     * currents (never decohering over time), breathing and surging directly on live beats.
     */
    const drawThinkingOrb = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const reactivePulse = Math.min(1, sBass * 0.72 + beatPulse * 0.65)
      const baseR = Math.min(minDim * 0.42, minDim * (0.285 + reactivePulse * 0.1 * gain))
      const presence = 0.68 + activity * 0.32

      const yaw = orbitPhase
      const pitch = Math.sin(orbitPhase) * 0.44
      const cosY = Math.cos(yaw)
      const sinY = Math.sin(yaw)
      const cosP = Math.cos(pitch)
      const sinP = Math.sin(pitch)

      const fontSize = Math.max(8, Math.min(14, Math.round(minDim / 23)))
      ctx.font = `700 ${fontSize}px var(--zuno-mono-font, ui-monospace, SFMono-Regular, Menlo, monospace)`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const rampMax = ASCII_RAMP.length - 1

      // Two passes: back hemisphere first (z2 < 0), then bright front hemisphere (z2 >= 0)
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < THINKING_COUNT; i++) {
          const p = THINKING_PARTICLES[i]
          const bandVal = smoothBands[p.band] * gain

          // Coherent exact-harmonic stream velocity so the 3 currents stay crisp forever
          const streamOrbit = p.stream === 0 ? orbitPhase : p.stream === 1 ? -orbitPhase : orbitPhase * 2
          const theta = p.theta0 + streamOrbit + Math.sin(wavePhase + p.phi0 * 2) * (0.08 + bandVal * 0.25)
          const phi =
            p.phi0 +
            Math.sin(wavePhase + p.theta0) * (0.06 + (bandVal * 0.22 + beatPulse * 0.14) * activity)
          const radial =
            1 +
            Math.sin(p.theta0 * 2 + wavePhase * 2 + p.stream * 2.1) * (0.04 + sMid * 0.14 * gain) +
            (bandVal * 0.28 + beatPulse * 0.16) * activity

          const sinPhi = Math.sin(phi)
          const x0 = sinPhi * Math.cos(theta) * radial
          const y0 = Math.cos(phi) * radial
          const z0 = sinPhi * Math.sin(theta) * radial

          const x1 = x0 * cosY - z0 * sinY
          const z1 = x0 * sinY + z0 * cosY
          const y2 = y0 * cosP - z1 * sinP
          const z2 = y0 * sinP + z1 * cosP

          if ((pass === 0 && z2 >= 0) || (pass === 1 && z2 < 0)) continue

          const persp = 2.6 / (2.6 - z2 * 0.65)
          const sx = cx + x1 * baseR * persp
          const sy = cy + y2 * baseR * persp
          const depth = Math.max(0, Math.min(1, (z2 + 1.15) / 2.3))

          const lum = Math.max(
            0,
            Math.min(1, depth * 0.62 + (bandVal * 0.36 + beatPulse * 0.24) * p.sizeMul),
          )
          const charIdx = Math.max(1, Math.min(rampMax, Math.round(1 + lum * (rampMax - 1))))
          const alpha = (0.2 + depth * 0.78) * presence

          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (isMultiColor) {
            col = sampleColorAt(p.stream * 0.31 + depth * 0.22 + (p.band / BANDS) * 0.25, cPhase)
            if (depth > 0.78) col = mixRgb(col, palette.fg, 0.35)
          } else {
            col = depth > 0.72 ? mixRgb(palette.primary, palette.fg, 0.42) : palette.primary
          }

          ctx.fillStyle = rgba(col, alpha)
          ctx.fillText(ASCII_RAMP[charIdx], sx, sy)
        }
      }
    }

    /**
     * 3. Ripple Dots (ASCII edition — inspired by fabrickit.org/r/ripple.json):
     * Tactile 3D monospace ASCII sphere where concentric fabric ripples and traveling wave
     * creases sweep across the orb, blooming from `.` `:` troughs into `*` `#` `%` `@` crests.
     */
    const drawDotRipple = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const reactivePulse = Math.min(1, sBass * 0.7 + beatPulse * 0.65)
      const baseR = Math.min(minDim * 0.42, minDim * (0.305 + reactivePulse * 0.085 * gain))
      const presence = 0.7 + activity * 0.3

      const rotY = orbitPhase
      const rotX = 0.26 + Math.sin(orbitPhase) * 0.14
      const cosY = Math.cos(rotY)
      const sinY = Math.sin(rotY)
      const cosX = Math.cos(rotX)
      const sinX = Math.sin(rotX)

      // Pole from which concentric ripples radiate across the ASCII sphere
      const poleX = Math.cos(orbitPhase) * 0.55
      const poleY = Math.sin(orbitPhase) * 0.55
      const poleZ = Math.sqrt(Math.max(0.1, 1 - poleX * poleX - poleY * poleY))

      const fontSize = Math.max(8, Math.min(13, Math.round(minDim / 25)))
      ctx.font = `700 ${fontSize}px var(--zuno-mono-font, ui-monospace, SFMono-Regular, Menlo, monospace)`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const rampMax = ASCII_RAMP.length - 1

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < RIPPLE_DOT_COUNT; i++) {
          const d = RIPPLE_DOTS[i]
          const bandVal = smoothBands[d.band] * gain

          const dotPole = Math.max(-1, Math.min(1, d.x * poleX + d.y * poleY + d.z * poleZ))
          const arcDist = Math.acos(dotPole)

          const primaryWave = Math.sin(arcDist * 7.5 - rippleWavePhase)
          const secondaryWave = Math.cos(arcDist * 13.0 - rippleWavePhase * 2 + d.lon * 2.0)
          const crease =
            (primaryWave * 0.68 + secondaryWave * 0.32) *
            (0.04 + activity * (sBass * 0.16 * gain + beatPulse * 0.14 * gain + bandVal * 0.1))

          const rScale = 1 + crease
          const x0 = d.x * rScale
          const y0 = d.y * rScale
          const z0 = d.z * rScale

          const x1 = x0 * cosY - z0 * sinY
          const z1 = x0 * sinY + z0 * cosY
          const y2 = y0 * cosX - z1 * sinX
          const z2 = y0 * sinX + z1 * cosX

          if ((pass === 0 && z2 >= 0) || (pass === 1 && z2 < 0)) continue

          const persp = 2.7 / (2.7 - z2 * 0.62)
          const sx = cx + x1 * baseR * persp
          const sy = cy + y2 * baseR * persp
          const depth = Math.max(0, Math.min(1, (z2 + 1.15) / 2.3))

          const crestBoost = Math.max(0, primaryWave) * (0.24 + sEnergy * 0.55 + beatPulse * 0.55)
          const lum = Math.max(0, Math.min(1, depth * 0.52 + crestBoost * 0.62))
          const charIdx = Math.max(1, Math.min(rampMax, Math.round(1 + lum * (rampMax - 1))))
          const alpha = (0.18 + depth * 0.62 + crestBoost * 0.24) * presence

          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (isMultiColor) {
            col = sampleColorAt(arcDist / Math.PI + crestBoost * 0.18, cPhase)
            if (crestBoost > 0.55 && depth > 0.5) {
              col = mixRgb(col, palette.fg, 0.38)
            }
          } else {
            col = mixRgb(palette.primary, palette.fg, Math.min(0.7, crestBoost * 0.65))
          }

          ctx.fillStyle = rgba(col, alpha)
          ctx.fillText(ASCII_RAMP[charIdx], sx, sy)
        }
      }
    }

    /**
     * 4. ASCII Orb:
     * Pure monospace terminal ASCII illuminated 3D sphere shaded with a 4x4 ordered Bayer
     * dithering matrix and classic ASCII luminance ramp (` .:-=+*#%@`).
     */
    const drawAsciiOrb = (cPhase: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const reactivePulse = Math.min(1, sBass * 0.72 + beatPulse * 0.65)
      const sphereR = Math.min(minDim * 0.43, minDim * (0.295 + reactivePulse * 0.095 * gain))
      const presence = 0.62 + activity * 0.38

      const cell = Math.max(7.5, Math.min(13, Math.round(minDim / 26)))
      const fontSize = Math.round(cell * 1.08)
      ctx.font = `700 ${fontSize}px var(--zuno-mono-font, ui-monospace, SFMono-Regular, Menlo, monospace)`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const lxRaw = Math.cos(orbitPhase) * 0.62 - 0.24
      const lyRaw = Math.sin(orbitPhase) * 0.38 - 0.42
      const lzRaw = 0.78
      const lLen = Math.hypot(lxRaw, lyRaw, lzRaw)
      const lx = lxRaw / lLen
      const ly = lyRaw / lLen
      const lz = lzRaw / lLen

      const halfCols = Math.ceil((sphereR * 1.15) / cell)
      const halfRows = Math.ceil((sphereR * 1.15) / cell)
      const rampMax = ASCII_RAMP.length - 1
      const spin = orbitPhase

      for (let gy = -halfRows; gy <= halfRows; gy++) {
        const py = cy + gy * cell
        const nyBase = (gy * cell) / sphereR
        const ny2 = nyBase * nyBase
        if (ny2 > 1.2) continue

        for (let gx = -halfCols; gx <= halfCols; gx++) {
          const px = cx + gx * cell
          const nxBase = (gx * cell) / sphereR
          const r2 = nxBase * nxBase + ny2

          const ang = Math.atan2(nyBase, nxBase)
          const bIdx = Math.floor((((ang + Math.PI) / TAU) % 1) * BANDS) % BANDS
          const band = smoothBands[bIdx] * gain
          const edgeLimit =
            1 + activity * (band * 0.16 + beatPulse * 0.06 + Math.sin(ang * 4 + wavePhase) * 0.03)
          if (r2 > edgeLimit * edgeLimit) continue

          const normR2 = Math.min(0.999, r2 / (edgeLimit * edgeLimit))
          const nz = Math.sqrt(Math.max(0, 1 - normR2))
          const nx = nxBase / edgeLimit
          const ny = nyBase / edgeLimit

          const lon = Math.atan2(nx, nz) + spin
          const lat = Math.asin(Math.max(-1, Math.min(1, ny)))
          const surfaceWave =
            (Math.sin(lon * 4 + lat * 3 + wavePhase * 2) * 0.5 +
              Math.cos(lat * 6 - wavePhase * 2) * 0.5) *
            (0.05 + activity * (band * 0.26 + beatPulse * 0.16))

          const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz)
          const spec =
            Math.pow(Math.max(0, nz * 0.65 + ndotl * 0.55), 5) * (0.32 + sTreble * 0.6 + beatPulse * 0.35)
          const fresnel = Math.pow(1 - nz, 2.2) * (0.28 + reactivePulse * 0.55 * gain)
          const rawLum = Math.max(0, Math.min(1, 0.12 + ndotl * 0.72 + spec + fresnel + surfaceWave))

          const bx = ((gx % 4) + 4) % 4
          const by = ((gy % 4) + 4) % 4
          const bayer = BAYER_4X4[by * 4 + bx]
          const dithered = Math.max(0, Math.min(1, rawLum + (bayer - 0.5) * 0.24))

          const charIdx = Math.round(dithered * rampMax)
          if (charIdx <= 0) continue

          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (isMultiColor) {
            const colorU = (lon / TAU + ny * 0.25 + 1) % 1
            col = sampleColorAt(colorU, cPhase)
            if (spec > 0.22) {
              col = mixRgb(col, palette.fg, Math.min(0.75, spec * 0.9))
            }
          } else {
            col = mixRgb(palette.primary, palette.fg, Math.min(1, spec * 1.1 + fresnel * 0.4))
          }

          ctx.fillStyle = rgba(col, (0.28 + dithered * 0.72) * presence)
          ctx.fillText(ASCII_RAMP[charIdx], px, py)
        }
      }
    }

    /**
     * 5. Pixel Matrix:
     * Crisp retro square-pixel LED dot-matrix equalizer with quantized glowing cells,
     * subtle background pixel lattice, and falling peak pixels.
     */
    const drawPixelMatrix = (t: number, dt: number) => {
      const padX = Math.max(12, width * 0.05)
      const padY = Math.max(10, height * 0.1)
      const usableW = width - padX * 2
      const usableH = height - padY * 2
      const cell = Math.max(6, Math.min(12, Math.floor(Math.min(usableW / 24, usableH / 10))))
      const gap = Math.max(2, Math.round(cell * 0.28))
      const step = cell + gap
      const cols = Math.max(12, Math.min(56, Math.floor((usableW + gap) / step)))
      const rows = Math.max(6, Math.min(20, Math.floor((usableH + gap) / step)))
      const gridW = cols * step - gap
      const gridH = rows * step - gap
      const startX = Math.round((width - gridW) * 0.5)
      const startY = Math.round((height - gridH) * 0.5)
      const half = cols * 0.5
      const presence = 0.54 + activity * 0.46
      const peakFall = 7.5 * dt

      for (let c = 0; c < cols; c++) {
        const distFromCenter = Math.abs(c - (half - 0.5)) / half
        const bandF = distFromCenter * (BANDS - 1)
        const b0 = Math.floor(bandF)
        const b1 = Math.min(BANDS - 1, b0 + 1)
        const frac = bandF - b0
        const raw = smoothBands[b0] * (1 - frac) + smoothBands[b1] * frac
        const shaped = Math.min(1, Math.pow(raw * gain, 0.9))

        const idleRows = 1 + Math.round(Math.exp(-distFromCenter * distFromCenter * 3.5) * 1.4)
        const levelRows = Math.min(rows, Math.max(idleRows, Math.round(shaped * rows * activity + idleRows * (1 - activity))))

        if (levelRows > peaks[c]) {
          peaks[c] = levelRows
        } else {
          peaks[c] = Math.max(levelRows, peaks[c] - peakFall)
        }
        const peakRow = Math.min(rows - 1, Math.floor(peaks[c]))
        const x = startX + c * step

        for (let r = 0; r < rows; r++) {
          const y = startY + (rows - 1 - r) * step
          const isLit = r < levelRows
          const isPeak = r === peakRow && peakRow >= idleRows

          if (!isLit && !isPeak) {
            continue
          }

          const rowFrac = r / Math.max(1, rows - 1)
          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (colorMode === 'rgb' || colorMode === 'neon') {
            col = sampleColorAt(c / cols + rowFrac * 0.16, t)
          } else if (colorMode === 'spectrum') {
            col = rowFrac < 0.5
              ? mixRgb(palette.treble, palette.mid, rowFrac * 2)
              : mixRgb(palette.mid, palette.bass, (rowFrac - 0.5) * 2)
          } else {
            col = mixRgb(palette.primary, palette.fg, rowFrac * 0.45)
          }

          if (isPeak) {
            ctx.fillStyle = rgba(mixRgb(col, palette.fg, 0.55), 0.95 * presence)
          } else {
            ctx.fillStyle = rgba(col, (0.48 + rowFrac * 0.5) * presence)
          }
          ctx.fillRect(x, y, cell, cell)
        }
      }
    }

    /**
     * 6. ASCII Wave:
     * Full-stage monospace terminal ASCII interference field where bass, mid, and treble
     * waves ripple across a crisp character grid (` .:-=+*#%@`).
     */
    const drawAsciiWave = (t: number) => {
      const cell = Math.max(8, Math.min(14, Math.round(Math.min(width / 34, height / 13))))
      const cols = Math.max(16, Math.floor((width - 16) / cell))
      const rows = Math.max(7, Math.floor((height - 12) / cell))
      const startX = (width - (cols - 1) * cell) * 0.5
      const startY = (height - (rows - 1) * cell) * 0.5
      const presence = 0.58 + activity * 0.42
      const rampMax = ASCII_RAMP.length - 1

      ctx.font = `700 ${Math.round(cell * 1.02)}px var(--zuno-mono-font, ui-monospace, SFMono-Regular, Menlo, monospace)`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      for (let gx = 0; gx < cols; gx++) {
        const u = gx / Math.max(1, cols - 1)
        const bIdx = Math.min(BANDS - 1, Math.floor(u * BANDS))
        const band = smoothBands[bIdx] * gain
        const env = Math.sin(u * Math.PI)
        const amp = (0.14 + (0.24 + band * 0.54 + sBass * 0.16 + beatPulse * 0.12) * activity) * env
        const waveY1 = 0.5 + Math.sin(u * Math.PI * 3.2 - wavePhase * 2) * amp
        const waveY2 = 0.5 + Math.cos(u * Math.PI * 5.0 + wavePhase) * amp * 0.65
        const px = startX + gx * cell

        for (let gy = 0; gy < rows; gy++) {
          const v = gy / Math.max(1, rows - 1)
          const d1 = Math.abs(v - waveY1)
          const d2 = Math.abs(v - waveY2)
          const ridge1 = Math.exp(-d1 * d1 * (16 - sBass * 5))
          const ridge2 = Math.exp(-d2 * d2 * 22) * 0.68
          const field = Math.min(1, ridge1 + ridge2)
          if (field < 0.08) continue

          const bx = gx & 3
          const by = gy & 3
          const bayer = BAYER_4X4[by * 4 + bx]
          const dithered = Math.max(0, Math.min(1, field + (bayer - 0.5) * 0.18))
          const charIdx = Math.round(dithered * rampMax)
          if (charIdx <= 0) continue

          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (isMultiColor) {
            col = sampleColorAt(u + v * 0.15, t)
            if (field > 0.85) col = mixRgb(col, palette.fg, 0.35)
          } else {
            col = mixRgb(palette.primary, palette.fg, Math.min(0.65, field * 0.55))
          }

          ctx.fillStyle = rgba(col, (0.22 + field * 0.78) * presence)
          ctx.fillText(ASCII_RAMP[charIdx], px, startY + gy * cell)
        }
      }
    }

    const drawWaveBars = (t: number, dt: number) => {
      const rawBars = Math.max(22, Math.min(64, Math.round(width / 15)))
      const barCount = rawBars & ~1
      const half = barCount / 2
      const padX = Math.max(12, width * 0.05)
      const usableW = width - padX * 2
      const gap = Math.max(2.5, Math.min(8, usableW / (barCount * 2.6)))
      const barW = Math.max(2.5, (usableW - gap * (barCount - 1)) / barCount)
      const baselineY = height * 0.7
      const maxH = height * 0.6
      const peakFall = Math.max(52, height * 0.34) * dt
      const dotGap = Math.max(5, height * 0.025)
      const dotR = Math.max(1.3, Math.min(4.2, barW * 0.34))
      const presence = 0.42 + activity * 0.58

      const perBarMulti = colorMode === 'rgb' || colorMode === 'neon'

      let sharedBarGrad: CanvasGradient | null = null
      let sharedRefGrad: CanvasGradient | null = null
      if (!perBarMulti) {
        sharedBarGrad = ctx.createLinearGradient(0, baselineY - maxH, 0, baselineY)
        sharedBarGrad.addColorStop(0, rgba(palette.fg, 0.92 * presence))
        sharedBarGrad.addColorStop(0.42, rgba(palette.bass, 0.85 * presence))
        sharedBarGrad.addColorStop(0.76, rgba(palette.mid, 0.68 * presence))
        sharedBarGrad.addColorStop(1, rgba(palette.treble, 0.25 * presence))

        const refMaxH = Math.max(4, height - baselineY - 4)
        sharedRefGrad = ctx.createLinearGradient(0, baselineY + 3, 0, baselineY + 3 + refMaxH)
        sharedRefGrad.addColorStop(0, rgba(palette.mid, 0.22 * presence))
        sharedRefGrad.addColorStop(1, rgba(palette.mid, 0))
      }

      const refMaxH = Math.max(4, height - baselineY - 4)

      for (let i = 0; i < barCount; i++) {
        const distFromCenter = Math.abs(i - (half - 0.5)) / half
        const bandF = distFromCenter * (BANDS - 1)
        const b0 = Math.floor(bandF)
        const b1 = Math.min(BANDS - 1, b0 + 1)
        const frac = bandF - b0
        const raw = smoothBands[b0] * (1 - frac) + smoothBands[b1] * frac
        const shaped = Math.min(1, Math.pow(raw * gain, 0.92))

        const idleCurve = Math.exp(-distFromCenter * distFromCenter * 3.4)
        const idleH = Math.max(4, (5 + idleCurve * 15) * Math.min(2.2, height / 130))
        const activeH = Math.max(idleH, shaped * maxH)
        const h = idleH + (activeH - idleH) * Math.max(activity, shaped)

        if (h > peaks[i]) {
          peaks[i] = h
        } else {
          peaks[i] = Math.max(h, peaks[i] - peakFall)
        }

        const x = padX + i * (barW + gap)
        const barColor = perBarMulti ? sampleColorAt(i / barCount, t) : palette.primary

        if (perBarMulti) {
          ctx.fillStyle = rgba(barColor, (0.58 + shaped * 0.4) * presence)
        } else if (sharedBarGrad) {
          ctx.fillStyle = sharedBarGrad
        }
        ctx.beginPath()
        ctx.roundRect(x, baselineY - h, barW, h, barW * 0.5)
        ctx.fill()

        const refH = Math.min(refMaxH, h * 0.34)
        if (refH > 2) {
          ctx.fillStyle = perBarMulti
            ? rgba(barColor, 0.16 * presence)
            : (sharedRefGrad ?? rgba(palette.mid, 0.18 * presence))
          ctx.beginPath()
          ctx.roundRect(x, baselineY + 3, barW, refH, barW * 0.5)
          ctx.fill()
        }

        if (peaks[i] > idleH + 2) {
          ctx.fillStyle = rgba(
            perBarMulti ? mixRgb(barColor, palette.fg, 0.35) : palette.primary,
            0.86 * Math.min(1, (peaks[i] - idleH) / 8),
          )
          ctx.beginPath()
          ctx.arc(x + barW * 0.5, baselineY - peaks[i] - dotGap, dotR, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    const drawRadialRing = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const maxRadius = minDim * 0.47
      const innerR = minDim * (0.21 + sBass * 0.048 * gain)
      const gapFromRing = Math.max(4, minDim * 0.022)
      const maxBarLen = Math.max(8, maxRadius - innerR - gapFromRing - 6)
      const rays = minDim > 260 ? 64 : 48
      const presence = 0.48 + activity * 0.52

      const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, innerR * 1.15)
      coreGrad.addColorStop(0, rgba(palette.bass, (0.16 + sBass * 0.24) * presence))
      coreGrad.addColorStop(1, rgba(palette.bass, 0))
      ctx.fillStyle = coreGrad
      ctx.beginPath()
      ctx.arc(cx, cy, innerR * 1.15, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = rgba(palette.primary, (0.42 + sBass * 0.42) * presence)
      ctx.lineWidth = Math.max(1.4, minDim * 0.0055)
      ctx.beginPath()
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2)
      ctx.stroke()

      ctx.lineCap = 'round'
      const rayWidth = Math.max(1.7, Math.min(4.2, minDim * 0.0115))
      const fullWheelColor = colorMode === 'rgb' || colorMode === 'neon'
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * TAU - Math.PI / 2 + orbitPhase
        const mirrorIdx = i < rays / 2 ? i : rays - 1 - i
        const bIdx = Math.min(BANDS - 1, Math.floor((mirrorIdx / (rays / 2)) * BANDS))
        const v = Math.min(1, smoothBands[bIdx] * gain)
        const idleLen =
          Math.max(3.5, minDim * 0.022) + (i % 2 === 0 ? Math.max(2, minDim * 0.012) : 0)
        const len = Math.min(maxBarLen, idleLen + v * (maxBarLen - idleLen))

        const x0 = cx + Math.cos(angle) * (innerR + gapFromRing)
        const y0 = cy + Math.sin(angle) * (innerR + gapFromRing)
        const x1 = cx + Math.cos(angle) * (innerR + gapFromRing + len)
        const y1 = cy + Math.sin(angle) * (innerR + gapFromRing + len)

        const c = fullWheelColor
          ? sampleColorAt(i / rays, t)
          : mixRgb(palette.bass, palette.treble, mirrorIdx / (rays / 2))
        ctx.strokeStyle = rgba(c, (0.38 + v * 0.6) * presence)
        ctx.lineWidth = rayWidth
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }

      const orbitR = Math.min(maxRadius - 3, innerR + gapFromRing + maxBarLen * 0.68 + 4)
      const orbitA = wavePhase
      ctx.fillStyle = rgba(palette.fg, 0.78 * presence)
      ctx.beginPath()
      ctx.arc(
        cx + Math.cos(orbitA) * orbitR,
        cy + Math.sin(orbitA) * orbitR,
        Math.max(2.2, Math.min(4.5, minDim * 0.01)),
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }

    const sceneRenderers: Record<
      Exclude<VisualizerStyleId, 'none'>,
      (cPhase: number, dt: number) => void
    > = {
      'dither-orb': (cPhase) => drawDitherOrb(cPhase),
      'dither-heart': (cPhase) => drawDitherHeart(cPhase),
      'dither-skull': (cPhase) => drawDitherSkull(cPhase),
      'thinking-orb': (cPhase) => drawThinkingOrb(cPhase),
      'dot-ripple': (cPhase) => drawDotRipple(cPhase),
      'ascii-orb': (cPhase) => drawAsciiOrb(cPhase),
      'pixel-matrix': (cPhase, dt) => drawPixelMatrix(cPhase, dt),
      'ascii-wave': (cPhase) => drawAsciiWave(cPhase),
      'wave-bars': (cPhase, dt) => drawWaveBars(cPhase, dt),
      'radial-ring': (cPhase) => drawRadialRing(cPhase),
    }

    const drawScene = (dt = 1 / 60) => {
      updateDynamicPalette(colorPhase)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const render = sceneRenderers[styleVariant] ?? sceneRenderers['dither-orb']
      render(colorPhase, dt)
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2)
      const nextW = Math.round(rect.width * nextDpr)
      const nextH = Math.round(rect.height * nextDpr)
      dpr = nextDpr
      width = rect.width
      height = rect.height
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW
        canvas.height = nextH
      }
      drawScene()
    }

    const renderFrame = (now: number) => {
      if (disposed) return
      rafId = 0
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000))
      lastTs = now

      if (document.hidden) {
        stopPolling()
        return
      }

      const playing = isPlayingRef.current

      if (playing) {
        startPollingIfNeeded()
        // Advance bounded phases proportional to real song energy & beats (never drifts over hours)
        orbitPhase = (orbitPhase + dt * (0.24 + sEnergy * 0.95 + beatPulse * 0.85)) % TAU
        wavePhase = (wavePhase + dt * (0.6 + sEnergy * 2.1 + beatPulse * 2.4)) % TAU
        rippleWavePhase =
          (rippleWavePhase + dt * (1.2 + sBass * 4.4 * gain + beatPulse * 5.8)) % TAU
        colorPhase = (colorPhase + dt * (0.065 + sEnergy * 0.085)) % 1
        sparkAccum = (sparkAccum + dt * (0.6 + sEnergy * 3.2 + beatPulse * 5.0)) % 4096

        if (demo) {
          const g = synthGroove(now / 1000, targetBands)
          targetBass = g.bass
          targetMid = g.mid
          targetTreble = g.treble
          targetEnergy = g.energy
        } else if (!isNative) {
          if (readSpectrumData(audioEl, webFreqBuf)) {
            let bSum = 0
            let mSum = 0
            let tSum = 0
            for (let i = 0; i < BANDS; i++) {
              const binIdx = WEB_BIN_INDICES[i]
              const val = Math.min(1, (webFreqBuf[binIdx] / 255) * (1 + (i / BANDS) * 0.45))
              targetBands[i] = val
              if (i < 5) bSum += val
              else if (i < 15) mSum += val
              else tSum += val
            }
            targetBass = Math.min(1, bSum / 5)
            targetMid = Math.min(1, mSum / 10)
            targetTreble = Math.min(1, tSum / 9)
            targetEnergy = Math.min(1, targetBass * 0.45 + targetMid * 0.35 + targetTreble * 0.2)
          } else {
            const g = synthGroove(now / 1000, targetBands)
            targetBass = g.bass * 0.72
            targetMid = g.mid * 0.72
            targetTreble = g.treble * 0.72
            targetEnergy = g.energy * 0.72
          }
        } else if (lastNativeSampleMs > 0 && now - lastNativeSampleMs > 450) {
          // Decay stale targets cleanly if an audio frame temporarily stalls instead of freezing
          const staleDecay = Math.exp(-dt * 4.5)
          targetBass *= staleDecay
          targetMid *= staleDecay
          targetTreble *= staleDecay
          targetEnergy *= staleDecay
          for (let i = 0; i < BANDS; i++) {
            targetBands[i] *= staleDecay
          }
        } else if (!hasNativeSignal) {
          targetEnergy = 0.06
          targetBass = 0.06
        }
      } else {
        stopPolling()
        targetBass = 0
        targetMid = 0
        targetTreble = 0
        targetEnergy = 0
        targetBands.fill(0)
      }

      if (kickBoostRef.current > 0.01) {
        const kb = kickBoostRef.current
        targetBass = Math.min(1, targetBass + kb * 0.9)
        targetEnergy = Math.min(1, targetEnergy + kb * 0.6)
        for (let i = 0; i < 7; i++) {
          targetBands[i] = Math.min(1, targetBands[i] + kb * (1 - i / 8))
        }
        kickBoostRef.current *= Math.pow(0.06, dt)
      }

      const atk = 1 - Math.exp(-dt * 28)
      const rel = 1 - Math.exp(-dt * 7.5)
      const lerpAR = (cur: number, tgt: number) => cur + (tgt - cur) * (tgt > cur ? atk : rel)

      const targetActivity = playing || kickBoostRef.current > 0.02 ? 1 : 0
      activity = lerpAR(activity, targetActivity)
      sBass = lerpAR(sBass, targetBass)
      sMid = lerpAR(sMid, targetMid)
      sTreble = lerpAR(sTreble, targetTreble)
      sEnergy = lerpAR(sEnergy, targetEnergy)
      for (let i = 0; i < BANDS; i++) {
        smoothBands[i] = lerpAR(smoothBands[i], targetBands[i])
      }

      // Dynamic beat-onset envelope: isolates real song kicks/snares above rolling loudness
      const avgAlpha = 1 - Math.exp(-dt * 1.6)
      bassAvg += (sBass - bassAvg) * avgAlpha
      midAvg += (sMid - midAvg) * avgAlpha
      const onset = Math.min(
        1,
        Math.max(0, (sBass - bassAvg) * 3.4 + (sMid - midAvg) * 1.4 + (kickBoostRef.current > 0.4 ? 0.85 : 0)),
      )
      const pulseDecay = 1 - Math.exp(-dt * 9.5)
      beatPulse = onset > beatPulse ? onset : beatPulse * (1 - pulseDecay)

      drawScene(dt)

      // Smoothly settle into the calm visible idle frame when paused, then sleep at 0% CPU
      const settledIdle =
        !playing &&
        activity < 0.004 &&
        sEnergy < 0.004 &&
        sBass < 0.004 &&
        beatPulse < 0.004 &&
        kickBoostRef.current < 0.01
      if (settledIdle) {
        activity = 0
        sBass = 0
        sMid = 0
        sTreble = 0
        sEnergy = 0
        bassAvg = 0
        midAvg = 0
        beatPulse = 0
        smoothBands.fill(0)
        drawScene()
        return
      }

      rafId = requestAnimationFrame(renderFrame)
    }

    const scheduleWake = () => {
      if (disposed) return
      lastTs = performance.now()
      pollInFlightSince = 0
      if (isPlayingRef.current && !document.hidden) startPollingIfNeeded()
      if (!rafId && !document.hidden) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }
    wakeRef.current = scheduleWake

    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(canvas)

    scheduleWake()

    const onWakeEvent = () => {
      if (document.hidden) {
        stopPolling()
        return
      }
      pollInFlightSince = 0
      drawScene()
      if (isPlayingRef.current) scheduleWake()
    }
    document.addEventListener('visibilitychange', onWakeEvent)
    window.addEventListener('focus', onWakeEvent)
    window.addEventListener('zuno:android-resumed', onWakeEvent)

    const mo = new MutationObserver(() => {
      palette = readPalette(colorMode, mode)
      drawScene()
    })
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    })

    return () => {
      disposed = true
      wakeRef.current = null
      if (rafId) cancelAnimationFrame(rafId)
      stopPolling()
      ro?.disconnect()
      mo.disconnect()
      document.removeEventListener('visibilitychange', onWakeEvent)
      window.removeEventListener('focus', onWakeEvent)
      window.removeEventListener('zuno:android-resumed', onWakeEvent)
    }
  }, [styleVariant, colorMode, intensity, mode, audioEl, demo])

  if (styleVariant === 'none') return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none block select-none border-0 bg-transparent', className)}
    />
  )
}
