/**
 * "Piano" — isolated finger movements (table 2.1). Five keys, one per finger (thumb = C … little finger = G).
 * The key of the target finger glows; bending only that finger presses it (u — key depth), and the key's note
 * is played when it reaches the bottom (the Vue component plays the sound). Fingers that moved together with
 * the target one shake their keys as a hint to keep them still. With a melody selected, the next notes are
 * shown above the keyboard as a simple hint of what to press.
 */
import type { Finger } from '@/model/config'
import { t } from '@/i18n'
import { clamp, COLORS, label, msg, roundRect, type GameScene, type Msg, type SceneInput } from './common'
import { NOTE_KEYS } from './melodies'

const FINGERS: Finger[] = [1, 2, 3, 4, 5]
/** How many upcoming notes are shown in the melody strip */
const STRIP_NOTES = 8
/** Key colours by finger (matching the note circles in the melody strip) */
const KEY_COLORS: Record<Finger, string> = {
  1: '#ef4444',
  2: '#f59e0b',
  3: '#22c55e',
  4: '#3b82f6',
  5: '#a855f7',
}

interface FloatingNote {
  finger: Finger
  age: number
}

export class PianoScene implements GameScene {
  /** Key the patient has to press now (set by the component) */
  private target: Finger | null = null
  /** Upcoming notes including the current one (empty in free play) */
  private upcoming: Finger[] = []
  /** Melody progress: played notes / total, null in free play */
  private progress: { done: number; total: number } | null = null
  private melodyTitle: Msg | null = null
  /** Fingers that moved together with the target one (engine feedback) */
  private moved: Finger[] = []
  /** Keys lit after a successful press, 1 → 0 */
  private glow: Record<Finger, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  private notes: FloatingNote[] = []
  private message: Msg = msg('games.piano.hint')
  private celebrate = 0
  private time = 0
  /**
   * The thumb is on the right of the screen: keys are laid out from G to C, so every key stays above its own
   * finger. Which side the thumb is on depends on the hand (left/right) and on how it is turned to the camera.
   */
  private thumbRight = false
  /** Detected hand, only for the caption */
  private hand: 'Left' | 'Right' | null = null

  setLayout(thumbRight: boolean, hand: 'Left' | 'Right' | null) {
    this.thumbRight = thumbRight
    this.hand = hand
  }

  /** Key position from the left edge, 0..4 */
  private slot(k: Finger): number {
    return this.thumbRight ? 5 - k : k - 1
  }

  setTarget(k: Finger | null) {
    this.target = k
  }

  /** Melody strip: upcoming notes, progress and title; null — free play */
  setMelody(state: { title: Msg; upcoming: Finger[]; done: number; total: number } | null) {
    if (!state) {
      this.upcoming = []
      this.progress = null
      this.melodyTitle = null
      return
    }
    this.upcoming = state.upcoming
    this.progress = { done: state.done, total: state.total }
    this.melodyTitle = state.title
  }

  setMovedFingers(fingers: Finger[]) {
    this.moved = fingers
  }

  /** The target key reached the bottom — its note is playing */
  onPress(k: Finger) {
    this.glow[k] = 1
    this.notes.push({ finger: k, age: 0 })
    this.message = msg('games.piano.hold')
  }

  onSuccess() {
    this.message = msg('games.piano.good')
  }

  onFail() {
    this.message = this.moved.length > 0 ? msg('games.piano.keepStill') : msg('games.piano.retry')
  }

  onMelodyComplete() {
    this.celebrate = 2.5
    this.message = msg('games.piano.bravo')
  }

  onPaused() {
    this.message = msg('games.piano.hint')
  }

  update(dt: number) {
    this.time += dt
    for (const k of FINGERS) this.glow[k] = Math.max(0, this.glow[k] - dt * 1.6)
    for (const n of this.notes) n.age += dt
    this.notes = this.notes.filter((n) => n.age < 1.6)
    this.celebrate = Math.max(0, this.celebrate - dt)
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, input: SceneInput) {
    // background
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#fef3c7')
    bg.addColorStop(1, '#fde68a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // keyboard geometry: five large keys in the lower part
    const margin = w * 0.06
    const gap = Math.max(6, w * 0.01)
    const kbTop = h * 0.4
    const kbH = h * 0.52
    const keyW = (w - 2 * margin - 4 * gap) / 5
    const depth = kbH * 0.07
    /** Finger names are written on the piano body below the keys */
    const nameSize = Math.min(18, keyW * 0.13)
    const keyH = kbH - depth - nameSize * 2.2

    // piano body
    ctx.fillStyle = '#1f2937'
    roundRect(ctx, margin - gap * 2, kbTop - gap * 3, w - 2 * margin + gap * 4, kbH + gap * 4, 18)
    ctx.fill()

    for (const k of FINGERS) {
      const x = margin + this.slot(k) * (keyW + gap)
      const isTarget = k === this.target
      const shake = this.moved.includes(k) ? Math.sin(this.time * 40) * 3 : 0
      const press = isTarget ? clamp(input.u, 0, 1) : 0
      const y = kbTop + press * depth
      // key
      ctx.fillStyle = this.moved.includes(k) ? '#fee2e2' : '#ffffff'
      roundRect(ctx, x + shake, y, keyW, keyH, 12)
      ctx.fill()
      if (isTarget) {
        // glowing frame and fill showing how far the key is pressed (goal line at θ_g)
        ctx.save()
        ctx.globalAlpha = 0.25 + 0.15 * Math.sin(this.time * 5)
        ctx.fillStyle = KEY_COLORS[k]
        roundRect(ctx, x, y, keyW, keyH, 12)
        ctx.fill()
        ctx.restore()
        ctx.lineWidth = 6
        ctx.strokeStyle = KEY_COLORS[k]
        roundRect(ctx, x + 3, y + 3, keyW - 6, keyH - 6, 10)
        ctx.stroke()
        const barH = keyH * 0.55
        const barX = x + keyW / 2 - 8
        const barY = y + keyH * 0.12
        ctx.fillStyle = 'rgba(15, 23, 42, 0.12)'
        roundRect(ctx, barX, barY, 16, barH, 8)
        ctx.fill()
        const reached = input.state === 'Holding' || input.state === 'Returning'
        ctx.fillStyle = reached ? COLORS.success : KEY_COLORS[k]
        const fill = barH * press
        roundRect(ctx, barX, barY + barH - fill, 16, Math.max(16, fill), 8)
        ctx.fill()
        ctx.strokeStyle = COLORS.text
        ctx.lineWidth = 3
        const gy = barY + barH * (1 - input.thetaG)
        ctx.beginPath()
        ctx.moveTo(barX - 8, gy)
        ctx.lineTo(barX + 24, gy)
        ctx.stroke()
      }
      if (this.glow[k] > 0) {
        ctx.fillStyle = `rgba(34, 197, 94, ${this.glow[k] * 0.45})`
        roundRect(ctx, x, y, keyW, keyH, 12)
        ctx.fill()
      }
      // note name and finger under it
      label(ctx, t(`games.piano.notes.${NOTE_KEYS[k]}`), x + keyW / 2 + shake, y + keyH * 0.82, {
        size: Math.min(34, keyW * 0.28),
        color: isTarget ? KEY_COLORS[k] : COLORS.text,
      })
      label(ctx, t(`fingers.${k}`), x + keyW / 2, kbTop + depth + keyH + nameSize * 1.3, {
        size: nameSize,
        color: '#f9fafb',
      })
    }

    // black keys between C–D, D–E, F–G (decoration), on the boundary between the two keys
    ctx.fillStyle = '#111827'
    for (const k of [1, 2, 4] as Finger[]) {
      const right = Math.max(this.slot(k), this.slot((k + 1) as Finger))
      const x = margin + right * (keyW + gap) - gap / 2 - keyW * 0.18
      roundRect(ctx, x, kbTop - gap, keyW * 0.36, keyH * 0.38, 6)
      ctx.fill()
    }

    // floating notes above a pressed key
    for (const n of this.notes) {
      const x = margin + this.slot(n.finger) * (keyW + gap) + keyW / 2
      const y = kbTop - 20 - n.age * h * 0.12
      ctx.save()
      ctx.globalAlpha = clamp(1 - n.age / 1.6, 0, 1)
      label(ctx, '♪', x + Math.sin(n.age * 6) * 12, y, { size: 44, color: KEY_COLORS[n.finger] })
      ctx.restore()
    }

    this.drawMelodyStrip(ctx, w, h)
    if (this.hand) {
      label(ctx, `✋ ${t(this.hand === 'Left' ? 'games.piano.leftHand' : 'games.piano.rightHand')}`, w - margin, kbTop - gap * 6, {
        size: Math.min(18, w * 0.02),
        align: 'right',
        color: COLORS.muted,
      })
    }

    if (this.celebrate > 0) {
      ctx.fillStyle = `rgba(34, 197, 94, ${Math.min(0.3, this.celebrate * 0.2)})`
      ctx.fillRect(0, 0, w, h)
    }
    label(ctx, this.message(), w / 2, h * 0.08 + 8, { size: Math.min(26, w * 0.028), bg: 'rgba(255,255,255,0.9)' })
  }

  /** Upcoming notes of the melody as coloured circles; the first one is the key to press now */
  private drawMelodyStrip(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const y = h * 0.26
    if (!this.progress || this.upcoming.length === 0) {
      label(ctx, t('games.piano.freePlay'), w / 2, y, { size: Math.min(22, w * 0.024), color: COLORS.muted })
      return
    }
    const title = this.melodyTitle ? this.melodyTitle() : ''
    label(ctx, `${title} · ${this.progress.done} / ${this.progress.total}`, w / 2, y - h * 0.08, {
      size: Math.min(20, w * 0.022),
      color: COLORS.muted,
    })
    const shown = this.upcoming.slice(0, STRIP_NOTES)
    const r = Math.min(28, w * 0.03)
    const step = r * 2.6
    const x0 = w / 2 - ((shown.length - 1) * step) / 2
    shown.forEach((k, i) => {
      const x = x0 + i * step
      const current = i === 0
      ctx.save()
      ctx.globalAlpha = current ? 1 : 0.75 - i * 0.06
      ctx.fillStyle = KEY_COLORS[k]
      ctx.beginPath()
      ctx.arc(x, y, current ? r * 1.25 : r, 0, Math.PI * 2)
      ctx.fill()
      if (current) {
        ctx.lineWidth = 4
        ctx.strokeStyle = COLORS.text
        ctx.stroke()
      }
      ctx.restore()
      label(ctx, t(`games.piano.notes.${NOTE_KEYS[k]}`), x, y, { size: current ? r * 0.8 : r * 0.65, color: '#fff' })
    })
  }
}
