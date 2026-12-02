import { COLORS, SPRITES, SPRITE_HEIGHT, SPRITE_WIDTH, type Pose } from './pitta-sprite'

export interface Pitta {
  x: number // left edge, in pixels of the art
  y: number // height above the ground
  facing: 1 | -1
  phase: 'rest' | 'crouch' | 'air'
  time: number // seconds into the phase
  length: number // seconds the phase lasts
  from: number
  to: number
  peak: number
  hopsLeft: number // more hops before the next rest
}

type Random = () => number

export function createPitta(width: number): Pitta {
  const x = Math.max(0, (width - SPRITE_WIDTH) / 2)
  return { x, y: 0, facing: 1, phase: 'rest', time: 0, length: 0.5, from: x, to: x, peak: 0, hopsLeft: 0 }
}

function startCrouch(p: Pitta): Pitta {
  return { ...p, y: 0, phase: 'crouch', time: 0, length: 0.09 }
}

function startHop(p: Pitta, width: number, random: Random): Pitta {
  const room = Math.max(0, width - SPRITE_WIDTH)
  const big = random() < 0.25
  const distance = big ? 22 + random() * 14 : 8 + random() * 8
  // Turn round rather than hop off the edge.
  const blocked = p.x + p.facing * distance < 0 || p.x + p.facing * distance > room
  const facing = blocked ? ((p.x > room / 2 ? -1 : 1) as 1 | -1) : p.facing
  const to = Math.min(room, Math.max(0, p.x + facing * distance))
  return { ...p, facing, phase: 'air', time: 0, length: big ? 0.56 : 0.3, from: p.x, to, peak: big ? 16 : 6 }
}

function startRest(p: Pitta, random: Random): Pitta {
  return { ...p, x: p.to, y: 0, phase: 'rest', time: 0, length: 0.4 + random() * 1.1, hopsLeft: 0 }
}

// Moves the bird on by `dt` seconds inside a strip `width` pixels wide.
export function stepPitta(p: Pitta, dt: number, width: number, random: Random = Math.random): Pitta {
  const next = { ...p, time: p.time + dt }
  if (next.time < next.length) {
    if (next.phase !== 'air') return next
    const t = next.time / next.length
    return { ...next, x: next.from + (next.to - next.from) * t, y: next.peak * 4 * t * (1 - t) }
  }
  if (next.phase === 'rest') {
    const facing = random() < 0.4 ? ((-next.facing) as 1 | -1) : next.facing
    return startCrouch({ ...next, facing, hopsLeft: 1 + Math.floor(random() * 4) })
  }
  if (next.phase === 'crouch') return startHop(next, width, random)
  const landed = { ...next, x: next.to, y: 0, hopsLeft: next.hopsLeft - 1 }
  return landed.hopsLeft > 0 ? startCrouch(landed) : startRest(landed, random)
}

export function poseOf(p: Pitta): Pose {
  if (p.phase === 'air') return 'jump'
  if (p.phase === 'crouch') return 'crouch'
  return p.time > 0.2 && p.time < 0.32 ? 'blink' : 'stand'
}

function draw(ctx: CanvasRenderingContext2D, p: Pitta): void {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  const left = Math.round(p.x)
  const top = height - SPRITE_HEIGHT - Math.round(p.y)
  SPRITES[poseOf(p)].forEach((row, r) => {
    for (let c = 0; c < SPRITE_WIDTH; c++) {
      const color = COLORS[row[c]]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(left + (p.facing === 1 ? c : SPRITE_WIDTH - 1 - c), top + r, 1, 1)
    }
  })
}

let stop: (() => void) | undefined

// Sets the bird hopping on the page's canvas, if it has one. Runs on every
// arrival, so it first stops the bird of the page before. It rests while out of
// view, and stands still for readers who ask for less motion.
export function setupPitta(): void {
  stop?.()
  stop = undefined
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.pitta-stage')
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let bird: Pitta | undefined
  let visible = false
  let frame = 0
  let last = 0

  const tick = (now: number) => {
    // A long gap, such as a hidden tab, must not turn into one giant step.
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (bird) {
      bird = stepPitta(bird, dt, canvas.width)
      draw(ctx, bird)
    }
    frame = requestAnimationFrame(tick)
  }
  const update = () => {
    cancelAnimationFrame(frame)
    if (reduce.matches) {
      bird = createPitta(canvas.width)
      draw(ctx, bird)
    } else if (visible) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  // One pixel of the art is --px screen pixels, so the canvas follows its box.
  const resize = new ResizeObserver(() => {
    const px = parseFloat(getComputedStyle(canvas).getPropertyValue('--px')) || 5
    canvas.width = Math.max(SPRITE_WIDTH, Math.floor(canvas.clientWidth / px))
    canvas.height = Math.floor(canvas.clientHeight / px)
    bird = createPitta(canvas.width)
    draw(ctx, bird)
  })
  const seen = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting
    update()
  })
  resize.observe(canvas)
  seen.observe(canvas)
  reduce.addEventListener('change', update)
  stop = () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    seen.disconnect()
    reduce.removeEventListener('change', update)
  }
}
