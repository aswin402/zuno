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

interface Ripple {
  r: number
  alpha: number
  speed: number
}

const BANDS = 24
const WEB_FREQ_LEN = 64
const WEB_BIN_INDICES = Uint8Array.from({ length: BANDS }, (_, i) =>
  Math.min(
    WEB_FREQ_LEN - 1,
    Math.floor(Math.pow(i / (BANDS - 1), 1.45) * (WEB_FREQ_LEN - 2)) + 1,
  ),
)
const FLUID_ENV_SMALL = Float32Array.from({ length: 97 }, (_, i) =>
  Math.pow(Math.sin((i / 96) * Math.PI), 1.55),
)
const FLUID_ENV_LARGE = Float32Array.from({ length: 161 }, (_, i) =>
  Math.pow(Math.sin((i / 160) * Math.PI), 1.55),
)
const INTENSITY_GAIN: Record<VisualizerIntensityId, number> = {
  subtle: 0.68,
  balanced: 1.0,
  dynamic: 1.42,
}

// 4x4 ordered Bayer dithering matrix normalized to [0..1) for crisp ASCII Dither Orb shading
const BAYER_4X4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
]
const ASCII_RAMP = ' .:-=+*#%@'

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
 * - Supports 8 audio-reactive styles: Sound Orb, Wave Bars, Harmonic Waves, Bass Ring,
 *   Voice Ring (glassy spectrum ribbon with cursor hover-bend), Mono Globe (two sculptural
 *   tubes that bloom into a 3D globe), Dither Orb (ordered Bayer ASCII halftone 3D sphere),
 *   and Ambient Halo — all with Theme, RGB Cycle, Neon Prism, Spectrum, and Mono color modes.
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
    let pollInFlight = false
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = 320
    let height = 160

    let palette = readPalette(colorMode, mode)
    const gain = INTENSITY_GAIN[intensity]
    const isNative = !demo && isTauriRuntime()
    const isMultiColor = colorMode === 'rgb' || colorMode === 'neon' || colorMode === 'spectrum'

    // Subtle desktop pointer tracking for Voice Ring / Mono Globe hover-bend physics
    let pointerActive = false
    let targetHoverX = 0
    let targetHoverY = 0
    let hoverX = 0
    let hoverY = 0
    const supportsHoverBend =
      (styleVariant === 'voice-ring' || styleVariant === 'mono-globe') &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: fine)').matches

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
    let activity = isPlayingRef.current ? 1 : 0
    let prevBass = 0
    let phase = 0.6
    const ripples: Ripple[] = []
    let lastTs = performance.now()
    let hasNativeSignal = false

    const sampleColorAt = (u: number, t: number): Rgb => {
      const wrapped = ((u % 1) + 1) % 1
      if (colorMode === 'rgb') {
        const l = mode === 'light' ? 0.45 : 0.62
        return hslToRgb(wrapped * 360 + t * 44, 0.94, l)
      }
      if (colorMode === 'neon') {
        const stops = mode === 'light' ? NEON_STOPS_LIGHT : NEON_STOPS_DARK
        return sampleStops(stops, wrapped + t * 0.08)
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

    const updateDynamicPalette = (t: number) => {
      if (colorMode === 'rgb') {
        const baseHue = t * 44
        const l = mode === 'light' ? 0.45 : 0.62
        palette.bass = hslToRgb(baseHue, 0.94, l)
        palette.mid = hslToRgb(baseHue + 120, 0.94, l)
        palette.treble = hslToRgb(baseHue + 240, 0.94, l)
        palette.primary = hslToRgb(baseHue + 60, 0.95, l)
      } else if (colorMode === 'neon') {
        const stops = mode === 'light' ? NEON_STOPS_LIGHT : NEON_STOPS_DARK
        const shift = t * 0.08
        palette.bass = sampleStops(stops, 0.5 + shift)
        palette.mid = sampleStops(stops, 0.25 + shift)
        palette.treble = sampleStops(stops, 0.0 + shift)
        palette.primary = sampleStops(stops, 0.75 + shift)
      }
    }

    const applyNativeLevels = (lvl: AudioLevels | null) => {
      if (!lvl) return
      const len = Math.min(BANDS, lvl.bands.length)
      for (let i = 0; i < len; i++) {
        targetBands[i] = lvl.bands[i] ?? 0
      }
      targetBass = lvl.bass
      targetMid = lvl.mid
      targetTreble = lvl.treble
      targetEnergy = lvl.energy
      if (lvl.energy > 0.005 || lvl.bass > 0.005) {
        hasNativeSignal = true
      }
    }

    const startPollingIfNeeded = () => {
      if (!isNative || pollTimer !== undefined || !isPlayingRef.current) return
      // On Android WebView, 100ms polling (smoothly interpolated to 60fps by lerpAR) prevents
      // saturating the JNI bridge during Play/Pause/Seek taps while keeping visuals fluid.
      const intervalMs = isDesktopTauriRuntime() ? 33 : 100
      const poll = () => {
        if (disposed || document.hidden || pollInFlight || !isPlayingRef.current) return
        pollInFlight = true
        zunoApi
          .audioLevels()
          .then((lvl) => {
            if (!disposed && isPlayingRef.current) applyNativeLevels(lvl)
          })
          .finally(() => {
            pollInFlight = false
          })
      }
      poll()
      pollTimer = window.setInterval(poll, intervalMs)
    }

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer)
        pollTimer = undefined
      }
    }

    const drawOrb = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const maxRadius = minDim * 0.48
      const baseR = minDim * 0.225
      const restScale = 0.88 + activity * 0.12
      const kickScale = restScale + sBass * 0.24 * gain
      const rCore = Math.min(baseR * kickScale, maxRadius * 0.64)

      // 1. Completely feathered radial glow guaranteed to fade to alpha 0 BEFORE canvas boundary
      const auraR = Math.min(rCore * (1.85 + sEnergy * 0.25), maxRadius)
      const auraGrad = ctx.createRadialGradient(cx, cy, rCore * 0.25, cx, cy, auraR)
      const glowAlpha = 0.11 + activity * 0.1 + sBass * 0.18
      auraGrad.addColorStop(0, rgba(palette.bass, glowAlpha))
      auraGrad.addColorStop(0.48, rgba(palette.mid, glowAlpha * 0.36))
      auraGrad.addColorStop(0.8, rgba(palette.treble, glowAlpha * 0.07))
      auraGrad.addColorStop(1, rgba(palette.treble, 0))
      ctx.fillStyle = auraGrad
      ctx.beginPath()
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2)
      ctx.fill()

      // 2. Expanding bass shockwave ripples
      const rippleStrokeW = Math.max(1.35, minDim * 0.005)
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        const edgeFade = Math.max(0, 1 - rp.r / (maxRadius * 0.98))
        const a = rp.alpha * edgeFade
        if (a <= 0.005) continue
        ctx.strokeStyle = rgba(sampleColorAt(i * 0.28, t), a)
        ctx.lineWidth = rippleStrokeW
        ctx.beginPath()
        ctx.arc(cx, cy, rp.r, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 3. Three organic harmonic Fourier-deformed fluid shells
      const shells = [
        { scale: 1.2, amp: 0.2, speed: 0.75, alpha: 0.16, color: palette.treble, bandOffset: 10 },
        { scale: 1.07, amp: 0.16, speed: -1.1, alpha: 0.28, color: palette.mid, bandOffset: 4 },
        { scale: 0.94, amp: 0.12, speed: 1.5, alpha: 0.88, color: palette.bass, bandOffset: 0 },
      ]

      const pts = minDim > 260 ? 96 : 56
      for (let s = 0; s < shells.length; s++) {
        const sh = shells[s]
        ctx.beginPath()
        for (let i = 0; i <= pts; i++) {
          const idx = i % pts
          const a = (idx / pts) * Math.PI * 2
          const bIdx = (Math.floor((idx / pts) * 12) + sh.bandOffset) % BANDS
          const bandVal = smoothBands[bIdx] * gain
          const harmonic =
            activity *
            (Math.sin(a * 3 + t * sh.speed * 1.4) * (0.032 + bandVal * sh.amp) +
              Math.cos(a * 5 - t * sh.speed * 0.9) * (0.02 + sTreble * 0.07 * gain))
          const rad = Math.min(maxRadius * 0.92, rCore * sh.scale * (1 + harmonic))
          const x = cx + Math.cos(a) * rad
          const y = cy + Math.sin(a) * rad
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.closePath()

        if (s === 2) {
          const coreGrad = ctx.createRadialGradient(
            cx - rCore * 0.2,
            cy - rCore * 0.22,
            rCore * 0.08,
            cx,
            cy,
            rCore * 1.1,
          )
          const coreOp = 0.62 + activity * 0.34
          coreGrad.addColorStop(0, rgba(palette.fg, coreOp))
          coreGrad.addColorStop(0.5, rgba(palette.bass, 0.5 + activity * 0.32))
          coreGrad.addColorStop(1, rgba(palette.mid, 0.18 + activity * 0.16))
          ctx.fillStyle = coreGrad
          ctx.fill()
          ctx.strokeStyle = rgba(palette.primary, 0.32 + activity * 0.22 + sBass * 0.3)
          ctx.lineWidth = Math.max(1.15, minDim * 0.0045)
          ctx.stroke()
        } else {
          ctx.fillStyle = rgba(sh.color, sh.alpha * (0.45 + activity * 0.35 + sEnergy * 0.45))
          ctx.fill()
          ctx.strokeStyle = rgba(sh.color, sh.alpha * (0.65 + activity * 0.55))
          ctx.lineWidth = Math.max(0.9, minDim * 0.0034)
          ctx.stroke()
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

    const drawFluidWave = (t: number) => {
      const cy = height * 0.52
      const maxAmp = height * 0.36
      const envLut = width > 640 ? FLUID_ENV_LARGE : FLUID_ENV_SMALL
      const steps = envLut.length - 1
      const presence = 0.45 + activity * 0.55
      const strokeScale = Math.max(1, Math.min(1.65, height / 190))
      const idleScale = Math.max(1, Math.min(2.1, height / 180))

      const ribbons = [
        {
          amp: Math.max(
            5.5 * idleScale,
            (0.14 + sBass * 0.9 * gain) * maxAmp * activity + 5.5 * idleScale * (1 - activity),
          ),
          freq: 2.2,
          speed: 2.1,
          fill: true,
          alpha: 0.2 * presence,
          strokeAlpha: 0.86 * presence,
          width: 2.1 * strokeScale,
          color: palette.bass,
          hueShift: 0,
        },
        {
          amp: Math.max(
            3.5 * idleScale,
            (0.1 + sMid * 0.76 * gain) * maxAmp * activity + 3.5 * idleScale * (1 - activity),
          ),
          freq: 3.4,
          speed: -2.8,
          fill: true,
          alpha: 0.12 * presence,
          strokeAlpha: 0.65 * presence,
          width: 1.6 * strokeScale,
          color: palette.mid,
          hueShift: 0.33,
        },
        {
          amp:
            (0.06 + sTreble * 0.62 * gain) * maxAmp * activity + 1.5 * idleScale * (1 - activity),
          freq: 5.4,
          speed: 4.0,
          fill: false,
          alpha: 0,
          strokeAlpha: 0.55 * presence,
          width: 1.2 * strokeScale,
          color: palette.treble,
          hueShift: 0.66,
        },
      ]

      ctx.strokeStyle = rgba(palette.fg, 0.12)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(width * 0.04, cy)
      ctx.lineTo(width * 0.96, cy)
      ctx.stroke()

      const useHorizontalMulti = colorMode === 'rgb' || colorMode === 'neon'

      for (const rib of ribbons) {
        ctx.beginPath()
        for (let i = 0; i <= steps; i++) {
          const u = i / steps
          const x = u * width
          const env = envLut[i]
          const bIdx = Math.min(BANDS - 1, Math.floor(u * BANDS))
          const localMod = 0.7 + smoothBands[bIdx] * 0.65 * activity
          const y =
            cy +
            Math.sin(u * Math.PI * 2 * rib.freq + t * rib.speed) * rib.amp * env * localMod
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        if (useHorizontalMulti) {
          const hGrad = ctx.createLinearGradient(0, 0, width, 0)
          for (let s = 0; s <= 4; s++) {
            const p = s / 4
            hGrad.addColorStop(p, rgba(sampleColorAt(p + rib.hueShift, t), rib.strokeAlpha))
          }
          ctx.strokeStyle = hGrad
        } else {
          ctx.strokeStyle = rgba(rib.color, rib.strokeAlpha)
        }
        ctx.lineWidth = rib.width
        ctx.stroke()

        if (rib.fill) {
          ctx.lineTo(width, cy)
          ctx.lineTo(0, cy)
          ctx.closePath()
          const fgGrad = ctx.createLinearGradient(0, cy - rib.amp, 0, cy + rib.amp)
          fgGrad.addColorStop(0, rgba(rib.color, rib.alpha))
          fgGrad.addColorStop(0.5, rgba(rib.color, rib.alpha * 0.35))
          fgGrad.addColorStop(1, rgba(rib.color, rib.alpha))
          ctx.fillStyle = fgGrad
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
        const angle = (i / rays) * Math.PI * 2 - Math.PI / 2 + t * 0.16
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
      const orbitA = t * (1.1 + sTreble * 1.5)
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

    /**
     * Voice Ring (inspired by Libraries.dev voice-ring):
     * A luminous glassy ribbon ring of light with layered chromatic silk bands,
     * harmonic audio displacement, stereo energy lean, and desktop cursor hover-bend.
     */
    const drawVoiceRing = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const maxR = minDim * 0.46
      const baseR = minDim * (0.285 + sBass * 0.042 * gain)
      const presence = 0.52 + activity * 0.48
      const energy = Math.min(1, sEnergy * gain)

      // Subtle audio-driven directional lean + desktop pointer hover-bend
      const audioLean = (sTreble - sBass) * 0.35 * activity
      const bendX = hoverX * 0.55 + audioLean * 0.28
      const bendY = hoverY * 0.55

      // 1. Soft atmospheric ring glow strictly within canvas bounds
      const glowR = Math.min(maxR, baseR * 1.48)
      const glowGrad = ctx.createRadialGradient(cx, cy, baseR * 0.55, cx, cy, glowR)
      const gAlpha = (0.09 + energy * 0.16) * presence
      glowGrad.addColorStop(0, rgba(palette.mid, 0))
      glowGrad.addColorStop(0.5, rgba(palette.primary, gAlpha))
      glowGrad.addColorStop(0.82, rgba(palette.treble, gAlpha * 0.32))
      glowGrad.addColorStop(1, rgba(palette.treble, 0))
      ctx.fillStyle = glowGrad
      ctx.beginPath()
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2)
      ctx.fill()

      // 2. Five layered luminous glassy ribbon strands
      const segs = minDim > 260 ? 96 : 64
      const layers = [
        { widthMul: 0.042, alpha: 0.18, rScale: 1.05, phaseOff: 0.0, speed: 0.85, hueOff: 0.0, freq: 2 },
        { widthMul: 0.028, alpha: 0.32, rScale: 1.015, phaseOff: 1.1, speed: -1.15, hueOff: 0.22, freq: 3 },
        { widthMul: 0.019, alpha: 0.58, rScale: 0.99, phaseOff: 2.3, speed: 1.45, hueOff: 0.48, freq: 4 },
        { widthMul: 0.012, alpha: 0.84, rScale: 1.0, phaseOff: 3.4, speed: -1.75, hueOff: 0.72, freq: 3 },
        { widthMul: 0.0055, alpha: 0.92, rScale: 1.004, phaseOff: 0.5, speed: 2.1, hueOff: 0.1, freq: 5 },
      ]

      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      const computePoint = (
        angle: number,
        layer: (typeof layers)[number],
      ): [number, number] => {
        const u = ((angle / (Math.PI * 2)) % 1 + 1) % 1
        const bIdx = Math.floor(u * BANDS) % BANDS
        const band = smoothBands[bIdx] * gain
        const idleBreath = Math.sin(angle * 2 + t * layer.speed * 0.7 + layer.phaseOff) * 0.022
        const voiceRipple =
          activity *
          (Math.sin(angle * layer.freq + t * layer.speed * 1.45 + layer.phaseOff) *
            (0.032 + band * 0.145) +
            Math.cos(angle * (layer.freq + 2) - t * layer.speed * 1.05) *
              (0.018 + sMid * 0.075 * gain))
        // Cursor hover-bend pulls the nearest rim gently toward the pointer
        const hoverPull = (Math.cos(angle) * bendX + Math.sin(angle) * bendY) * 0.13
        const rad = Math.min(maxR * 0.96, baseR * layer.rScale * (1 + idleBreath + voiceRipple + hoverPull))
        const squeezeX = 1 + Math.sin(t * 0.65 + layer.phaseOff) * 0.03 * (0.4 + activity * 0.6)
        const squeezeY = 1 - Math.sin(t * 0.65 + layer.phaseOff) * 0.03 * (0.4 + activity * 0.6)
        return [
          cx + Math.cos(angle) * rad * squeezeX + bendX * baseR * 0.08,
          cy + Math.sin(angle) * rad * squeezeY + bendY * baseR * 0.08,
        ]
      }

      for (let li = 0; li < layers.length; li++) {
        const layer = layers[li]
        const isSpecular = li === layers.length - 1
        const lw = Math.max(1.1, minDim * layer.widthMul * (0.85 + energy * 0.45))
        ctx.lineWidth = lw

        if (isMultiColor || colorMode === 'theme') {
          // Segmented smooth spectral glass ribbon around the full 360-degree loop
          let prev = computePoint(0, layer)
          for (let i = 1; i <= segs; i++) {
            const angle = (i / segs) * Math.PI * 2
            const cur = computePoint(angle, layer)
            const u = i / segs
            const c = isSpecular
              ? mixRgb(sampleColorAt(u + layer.hueOff, t), palette.fg, 0.72)
              : sampleColorAt(u + layer.hueOff, t)
            ctx.strokeStyle = rgba(c, layer.alpha * presence)
            ctx.beginPath()
            ctx.moveTo(prev[0], prev[1])
            ctx.lineTo(cur[0], cur[1])
            ctx.stroke()
            prev = cur
          }
        } else {
          // Mono sleek silver-glass loop
          ctx.beginPath()
          for (let i = 0; i <= segs; i++) {
            const angle = (i / segs) * Math.PI * 2
            const [x, y] = computePoint(angle, layer)
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.closePath()
          ctx.strokeStyle = rgba(palette.fg, layer.alpha * presence)
          ctx.stroke()
        }
      }
    }

    /**
     * Mono Globe (inspired by Libraries.dev voice-ring `type="mono"`):
     * Two sculptural intertwined tubes that gently orbit when calm and smoothly bloom
     * into a rotating 3D meridian/latitude globe as music energy & bass rise.
     */
    const drawMonoGlobe = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const maxR = minDim * 0.45
      const bloom = Math.min(1, activity * 0.32 + sEnergy * 0.92 * gain + sBass * 0.45 * gain)
      const radius = Math.min(maxR * 0.92, minDim * (0.275 + bloom * 0.085))
      const presence = 0.54 + activity * 0.46

      // 3D rotation angles (continuous orbital spin + subtle desktop pointer tilt)
      const yaw = t * 0.58 + hoverX * 0.65
      const pitch = 0.36 + Math.sin(t * 0.38) * 0.22 + hoverY * 0.55
      const cosY = Math.cos(yaw)
      const sinY = Math.sin(yaw)
      const cosP = Math.cos(pitch)
      const sinP = Math.sin(pitch)

      // Faint inner atmospheric core as the globe opens
      if (bloom > 0.04) {
        const coreGrad = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius * 1.12)
        coreGrad.addColorStop(0, rgba(palette.mid, (0.06 + bloom * 0.12) * presence))
        coreGrad.addColorStop(0.7, rgba(palette.primary, (0.03 + bloom * 0.06) * presence))
        coreGrad.addColorStop(1, rgba(palette.primary, 0))
        ctx.fillStyle = coreGrad
        ctx.beginPath()
        ctx.arc(cx, cy, radius * 1.12, 0, Math.PI * 2)
        ctx.fill()
      }

      const project3D = (x0: number, y0: number, z0: number) => {
        // Rotate around Y (yaw) then X (pitch)
        const x1 = x0 * cosY - z0 * sinY
        const z1 = x0 * sinY + z0 * cosY
        const y2 = y0 * cosP - z1 * sinP
        const z2 = y0 * sinP + z1 * cosP
        const persp = 2.6 / (2.6 - z2 * 0.65)
        return {
          x: cx + x1 * radius * persp,
          y: cy + y2 * radius * persp,
          z: z2,
        }
      }

      // 2 primary sculptural tubes always visible + 5 secondary globe meridians that unfurl with bloom
      const totalLoops = 7
      const segs = minDim > 260 ? 64 : 44
      const baseLineW = Math.max(1.4, minDim * 0.0115)

      ctx.lineCap = 'round'

      for (let li = 0; li < totalLoops; li++) {
        const isPrimary = li < 2
        const loopVis = isPrimary ? 1 : Math.max(0, Math.min(1, (bloom - (li - 2) * 0.09) * 1.8))
        if (loopVis <= 0.02) continue

        // Primary 2 tubes sit at clean sculpted orthogonal tilts; secondary loops fan into a full globe
        const tiltAngle = isPrimary
          ? li === 0
            ? 0.42 + bloom * 0.35
            : -0.42 - bloom * 0.35
          : ((li - 1) / (totalLoops - 1)) * Math.PI
        const rotOffset = isPrimary ? li * 1.1 + t * 0.25 : li * 0.48
        const cosT = Math.cos(tiltAngle)
        const sinT = Math.sin(tiltAngle)

        const tubeColor =
          colorMode === 'mono'
            ? palette.fg
            : sampleColorAt(li / totalLoops, t)

        let prev: { x: number; y: number; z: number } | null = null
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2
          const bIdx = (Math.floor((i / segs) * BANDS) + li * 3) % BANDS
          const band = smoothBands[bIdx] * gain
          // Subtle tube undulation reacting to audio frequency band
          const rMod = 1 + (band * 0.14 + Math.sin(a * 3 + t * 2.2 + li) * 0.025 * bloom) * loopVis
          const cx0 = Math.cos(a + rotOffset) * rMod
          const cy0 = Math.sin(a + rotOffset) * rMod
          // Tilt circle in 3D to form intersecting loops / globe meridians
          const x3 = cx0
          const y3 = cy0 * cosT
          const z3 = cy0 * sinT

          const pt = project3D(x3, y3, z3)
          if (prev) {
            const depth = ((pt.z + prev.z) * 0.5 + 1.1) * 0.5 // ~0 (back) to ~1 (front)
            const depthAlpha = Math.max(0.12, Math.min(1, 0.22 + depth * 0.78))
            const segW = baseLineW * (isPrimary ? 1.15 : 0.72) * (0.65 + depth * 0.55)
            ctx.lineWidth = segW
            ctx.strokeStyle = rgba(
              depth > 0.72 ? mixRgb(tubeColor, palette.fg, 0.38) : tubeColor,
              depthAlpha * loopVis * (isPrimary ? 0.9 : 0.72) * presence,
            )
            ctx.beginPath()
            ctx.moveTo(prev.x, prev.y)
            ctx.lineTo(pt.x, pt.y)
            ctx.stroke()
          }
          prev = pt
        }
      }

      // Subtle equatorial latitude ring when the globe opens up
      if (bloom > 0.18) {
        const eqAlpha = Math.min(1, (bloom - 0.18) * 1.4) * 0.52 * presence
        const eqColor = colorMode === 'mono' ? palette.fg : sampleColorAt(0.5, t)
        ctx.lineWidth = Math.max(1.0, baseLineW * 0.65)
        let prevEq: { x: number; y: number; z: number } | null = null
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2
          const bIdx = Math.floor((i / segs) * BANDS) % BANDS
          const rMod = 1 + smoothBands[bIdx] * 0.12 * gain
          const pt = project3D(Math.cos(a) * rMod, 0, Math.sin(a) * rMod)
          if (prevEq) {
            const depth = Math.max(0.15, Math.min(1, ((pt.z + prevEq.z) * 0.5 + 1.1) * 0.5))
            ctx.strokeStyle = rgba(eqColor, eqAlpha * depth)
            ctx.beginPath()
            ctx.moveTo(prevEq.x, prevEq.y)
            ctx.lineTo(pt.x, pt.y)
            ctx.stroke()
          }
          prevEq = pt
        }
      }
    }

    /**
     * Dither Orb (inspired by @chatcn-pro/dither-orb):
     * Retro-futuristic 3D illuminated sphere shaded with a 4x4 ordered Bayer dithering
     * matrix + monospace ASCII halftone glyph ramp, pulsing & shimmering with live audio.
     */
    const drawDitherOrb = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)
      const maxR = minDim * 0.44
      const sphereR = Math.min(maxR, minDim * (0.31 + sBass * 0.058 * gain))
      const presence = 0.58 + activity * 0.42

      // Soft tightly-feathered ambient backlight behind the dithered sphere
      const glowR = Math.min(minDim * 0.48, sphereR * 1.38)
      const bgGrad = ctx.createRadialGradient(cx, cy, sphereR * 0.15, cx, cy, glowR)
      bgGrad.addColorStop(0, rgba(palette.primary, (0.1 + sBass * 0.14) * presence))
      bgGrad.addColorStop(0.65, rgba(palette.mid, (0.04 + sEnergy * 0.06) * presence))
      bgGrad.addColorStop(1, rgba(palette.mid, 0))
      ctx.fillStyle = bgGrad
      ctx.beginPath()
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2)
      ctx.fill()

      // Adaptive monospace cell grid (keeps crisp legibility on phones and 4K monitors alike)
      const cell = Math.max(7.5, Math.min(13, Math.round(minDim / 26)))
      const fontSize = Math.round(cell * 1.08)
      ctx.font = `700 ${fontSize}px var(--zuno-mono-font, ui-monospace, SFMono-Regular, Menlo, monospace)`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      // Orbiting 3D key light direction
      const lxRaw = Math.cos(t * 0.72) * 0.62 - 0.22
      const lyRaw = Math.sin(t * 0.54) * 0.38 - 0.42
      const lzRaw = 0.78
      const lLen = Math.hypot(lxRaw, lyRaw, lzRaw)
      const lx = lxRaw / lLen
      const ly = lyRaw / lLen
      const lz = lzRaw / lLen

      const halfCols = Math.ceil((sphereR * 1.12) / cell)
      const halfRows = Math.ceil((sphereR * 1.12) / cell)
      const rampMax = ASCII_RAMP.length - 1
      const spin = t * (0.85 + sEnergy * 0.9)

      for (let gy = -halfRows; gy <= halfRows; gy++) {
        const py = cy + gy * cell
        const nyBase = (gy * cell) / sphereR
        const ny2 = nyBase * nyBase
        if (ny2 > 1.12) continue

        for (let gx = -halfCols; gx <= halfCols; gx++) {
          const px = cx + gx * cell
          const nxBase = (gx * cell) / sphereR
          const r2 = nxBase * nxBase + ny2

          // Audio-modulated edge displacement for organic breathing silhouette
          const ang = Math.atan2(nyBase, nxBase)
          const bIdx = Math.floor((((ang + Math.PI) / (Math.PI * 2)) % 1) * BANDS) % BANDS
          const band = smoothBands[bIdx] * gain
          const edgeLimit = 1 + activity * (band * 0.14 + Math.sin(ang * 4 + spin) * 0.035)
          if (r2 > edgeLimit * edgeLimit) continue

          const normR2 = Math.min(0.999, r2 / (edgeLimit * edgeLimit))
          const nz = Math.sqrt(Math.max(0, 1 - normR2))
          const nx = nxBase / edgeLimit
          const ny = nyBase / edgeLimit

          // Surface audio wave texture across rotating spherical coordinates
          const lon = Math.atan2(nx, nz) + spin
          const lat = Math.asin(Math.max(-1, Math.min(1, ny)))
          const surfaceWave =
            (Math.sin(lon * 4 + lat * 3 + t * 2.2) * 0.5 +
              Math.cos(lat * 6 - t * 1.9) * 0.5) *
            (0.08 + activity * (0.14 + band * 0.22))

          // Diffuse + specular + Fresnel rim lighting
          const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz)
          const spec = Math.pow(Math.max(0, nz * 0.65 + ndotl * 0.55), 5) * (0.4 + sTreble * 0.5)
          const fresnel = Math.pow(1 - nz, 2.2) * (0.35 + sBass * 0.45 * gain)
          const rawLum = Math.max(0, Math.min(1, 0.14 + ndotl * 0.72 + spec + fresnel + surfaceWave))

          // Apply 4x4 ordered Bayer dithering threshold
          const bx = ((gx % 4) + 4) % 4
          const by = ((gy % 4) + 4) % 4
          const bayer = BAYER_4X4[by * 4 + bx]
          const dithered = Math.max(0, Math.min(1, rawLum + (bayer - 0.5) * 0.24))

          const charIdx = Math.round(dithered * rampMax)
          if (charIdx <= 0) continue

          // Color each ASCII glyph smoothly across the 3D surface in RGB / Neon / Spectrum / Theme
          let col: Rgb
          if (colorMode === 'mono') {
            col = palette.fg
          } else if (isMultiColor) {
            const colorU = (lon / (Math.PI * 2) + ny * 0.25 + 1) % 1
            col = sampleColorAt(colorU, t)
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

    const drawAuroraPulse = (t: number) => {
      const cx = width * 0.5
      const cy = height * 0.44
      const minDim = Math.min(width, height)
      const presence = 0.42 + activity * 0.58

      const clouds = [
        {
          x: cx + Math.cos(t * 0.45) * width * 0.12,
          y: cy + Math.sin(t * 0.35) * height * 0.07,
          r: minDim * (0.4 + sBass * 0.16 * gain),
          color: palette.bass,
          alpha: (0.09 + sBass * 0.15 * gain) * presence,
        },
        {
          x: cx - Math.cos(t * 0.38 + 1.4) * width * 0.14,
          y: cy - Math.sin(t * 0.5 + 0.8) * height * 0.08,
          r: minDim * (0.33 + sMid * 0.13 * gain),
          color: palette.mid,
          alpha: (0.07 + sMid * 0.11 * gain) * presence,
        },
        {
          x: cx + Math.sin(t * 0.62) * width * 0.1,
          y: cy + Math.cos(t * 0.42) * height * 0.09,
          r: minDim * (0.28 + sTreble * 0.11 * gain),
          color: palette.treble,
          alpha: (0.05 + sTreble * 0.09 * gain) * presence,
        },
      ]

      for (const cl of clouds) {
        const g = ctx.createRadialGradient(cl.x, cl.y, 0, cl.x, cl.y, cl.r)
        g.addColorStop(0, rgba(cl.color, Math.min(0.28, cl.alpha)))
        g.addColorStop(0.65, rgba(cl.color, Math.min(0.08, cl.alpha * 0.3)))
        g.addColorStop(1, rgba(cl.color, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const rp of ripples) {
        const edgeFade = Math.max(0, 1 - rp.r / (minDim * 0.48))
        if (edgeFade <= 0.01) continue
        ctx.strokeStyle = rgba(palette.primary, rp.alpha * 0.42 * edgeFade)
        ctx.lineWidth = 1.15
        ctx.beginPath()
        ctx.arc(cx, cy, rp.r, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    const sceneRenderers: Record<
      Exclude<VisualizerStyleId, 'none'>,
      (t: number, dt: number) => void
    > = {
      orb: (t) => drawOrb(t),
      'wave-bars': (t, dt) => drawWaveBars(t, dt),
      'fluid-wave': (t) => drawFluidWave(t),
      'radial-ring': (t) => drawRadialRing(t),
      'voice-ring': (t) => drawVoiceRing(t),
      'mono-globe': (t) => drawMonoGlobe(t),
      'dither-orb': (t) => drawDitherOrb(t),
      'aurora-pulse': (t) => drawAuroraPulse(t),
    }

    const drawScene = (t: number, dt = 1 / 60) => {
      updateDynamicPalette(t)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      sceneRenderers[styleVariant](t, dt)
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
      drawScene(phase)
    }

    const renderFrame = (now: number) => {
      if (disposed) return
      rafId = 0
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000))
      lastTs = now

      if (document.hidden) {
        if (isPlayingRef.current) {
          rafId = requestAnimationFrame(renderFrame)
        }
        return
      }

      const playing = isPlayingRef.current

      if (playing) {
        startPollingIfNeeded()
        phase += dt * (0.9 + sEnergy * 0.85)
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
        } else if (!hasNativeSignal) {
          targetEnergy = 0.08
          targetBass = 0.08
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

      const atk = 1 - Math.exp(-dt * 24)
      const rel = 1 - Math.exp(-dt * 6.5)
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

      const hoverEase = 1 - Math.exp(-dt * 8)
      hoverX += ((pointerActive ? targetHoverX : 0) - hoverX) * hoverEase
      hoverY += ((pointerActive ? targetHoverY : 0) - hoverY) * hoverEase

      const bassJump = sBass - prevBass
      if ((bassJump > 0.065 && sBass > 0.32) || kickBoostRef.current > 0.75) {
        if (ripples.length < 4) {
          const minDim = Math.min(width, height)
          ripples.push({
            r: minDim * 0.21,
            alpha: 0.42,
            speed: minDim * 0.38,
          })
        }
      }
      prevBass = sBass

      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].r += ripples[i].speed * dt
        ripples[i].alpha -= dt * 0.62
        if (ripples[i].alpha <= 0.01) ripples.splice(i, 1)
      }

      drawScene(phase, dt)

      // Smoothly settle into the calm visible idle frame when paused, then sleep at 0% CPU
      const hoverSettled = Math.abs(hoverX) < 0.004 && Math.abs(hoverY) < 0.004 && !pointerActive
      const settledIdle =
        !playing &&
        hoverSettled &&
        activity < 0.004 &&
        sEnergy < 0.004 &&
        sBass < 0.004 &&
        ripples.length === 0 &&
        kickBoostRef.current < 0.01
      if (settledIdle) {
        activity = 0
        sBass = 0
        sMid = 0
        sTreble = 0
        sEnergy = 0
        hoverX = 0
        hoverY = 0
        smoothBands.fill(0)
        drawScene(phase)
        return
      }

      rafId = requestAnimationFrame(renderFrame)
    }

    const scheduleWake = () => {
      if (disposed) return
      lastTs = performance.now()
      if (isPlayingRef.current) startPollingIfNeeded()
      if (!rafId) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }
    wakeRef.current = scheduleWake

    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType !== 'mouse') return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const nx = ((ev.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5))
      const ny = ((ev.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5))
      const dist = Math.hypot(nx, ny)
      if (dist <= 1.35) {
        pointerActive = true
        const scale = dist > 1 ? 1 / dist : 1
        targetHoverX = nx * scale
        targetHoverY = ny * scale
        scheduleWake()
      } else if (pointerActive) {
        pointerActive = false
        targetHoverX = 0
        targetHoverY = 0
      }
    }

    const onPointerLeave = () => {
      pointerActive = false
      targetHoverX = 0
      targetHoverY = 0
    }

    if (supportsHoverBend) {
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    }

    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(canvas)

    scheduleWake()

    const onVis = () => {
      if (!document.hidden) {
        drawScene(phase)
        if (isPlayingRef.current) scheduleWake()
      }
    }
    document.addEventListener('visibilitychange', onVis)

    const mo = new MutationObserver(() => {
      palette = readPalette(colorMode, mode)
      drawScene(phase)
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
      document.removeEventListener('visibilitychange', onVis)
      if (supportsHoverBend) {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerleave', onPointerLeave)
      }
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
