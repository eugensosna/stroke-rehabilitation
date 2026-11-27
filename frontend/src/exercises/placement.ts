/**
 * Assessment of hand placement in the frame and hints for the patient on what to do next
 * ("move to the right", "closer to the camera", "turn your palm"…).
 * Pure logic without Vue/DOM; works with raw (unmirrored) landmarks,
 * and phrases directions the way the patient sees themselves on the mirrored screen.
 */
import type { HintParams } from '@/model/config'
import { toIsotropic, type Vec3 } from '@/model/coords'
import { palmWidthRatio } from '@/model/metrics'
import { handScale } from '@/model/scale'
import { localizedRecord } from '@/i18n'

export type PlacementIssue =
  | 'noHand'
  | 'moveRight'
  | 'moveLeft'
  | 'moveUp'
  | 'moveDown'
  | 'closer'
  | 'farther'
  | 'edgeOn'

/** Order of importance: the most important problem is shown first */
const PRIORITY: PlacementIssue[] = ['noHand', 'farther', 'moveRight', 'moveLeft', 'moveUp', 'moveDown', 'closer', 'edgeOn']

/** Hint texts in the UI language */
export const PLACEMENT_TEXTS = localizedRecord<PlacementIssue | 'ok'>([...PRIORITY, 'ok'], 'placement')

export type PlacementParams = Pick<
  HintParams,
  'edgeMargin' | 'centerMin' | 'centerMax' | 'scaleMin' | 'scaleMax' | 'palmWidthRatioMin'
>

export interface PlacementAssessment {
  /** All detected problems in order of importance (empty — all good) */
  issues: PlacementIssue[]
  /** Palm centre on screen (mirrored), fractions 0..1 */
  center: { x: number; y: number } | null
  /** s / min(W, H) — relative hand size */
  scale: number | null
  /** ‖P5 − P17‖_xy / s */
  palmRatio: number | null
}

/**
 * @param landmarks normalised landmarks (0..1) or null
 * @param mirrored whether the screen shows a mirrored image (then "right" for the patient = smaller frame x)
 */
export function assessPlacement(
  landmarks: readonly Vec3[] | null,
  W: number,
  H: number,
  params: PlacementParams,
  mirrored = true,
): PlacementAssessment {
  if (!landmarks || landmarks.length < 21 || W <= 0 || H <= 0) {
    return { issues: ['noHand'], center: null, scale: null, palmRatio: null }
  }
  const sx = (x: number) => (mirrored ? 1 - x : x)
  const xs = landmarks.map((p) => sx(p.x))
  const ys = landmarks.map((p) => p.y)
  const palm = [0, 5, 9, 13, 17]
  const center = {
    x: palm.reduce((a, i) => a + sx(landmarks[i].x), 0) / palm.length,
    y: palm.reduce((a, i) => a + landmarks[i].y, 0) / palm.length,
  }
  const P = toIsotropic(landmarks, W, H)
  const s = handScale(P)
  const scale = s / Math.min(W, H)
  const palmRatio = s > 0 ? palmWidthRatio(P, s) : 0

  const found = new Set<PlacementIssue>()
  const m = params.edgeMargin
  // cut off by the frame edge or the palm centre is too close to the edge
  if (Math.min(...xs) < m || center.x < params.centerMin) found.add('moveRight')
  if (Math.max(...xs) > 1 - m || center.x > params.centerMax) found.add('moveLeft')
  if (Math.min(...ys) < m || center.y < params.centerMin) found.add('moveDown')
  if (Math.max(...ys) > 1 - m || center.y > params.centerMax) found.add('moveUp')
  // the hand is cut off on opposite sides — it is simply too large
  if ((found.has('moveRight') && found.has('moveLeft')) || (found.has('moveUp') && found.has('moveDown'))) {
    found.delete('moveRight')
    found.delete('moveLeft')
    found.delete('moveUp')
    found.delete('moveDown')
    found.add('farther')
  }
  if (scale < params.scaleMin) found.add('closer')
  if (scale > params.scaleMax) found.add('farther')
  if (palmRatio < params.palmWidthRatioMin) found.add('edgeOn')

  return { issues: PRIORITY.filter((i) => found.has(i)), center, scale, palmRatio }
}

export interface PlacementLogEntry {
  /** Time, s (frame timestamp) */
  t: number
  issue: PlacementIssue | 'ok'
  text: string
}

/**
 * Stabilises the hint (a problem must persist for holdS seconds) and keeps a change log:
 * a new entry appears only when the main hint changes.
 */
export class PlacementGuide {
  private candidate: PlacementIssue | 'ok' | null = null
  private candidateSince = 0
  current: PlacementIssue | 'ok' | null = null
  last: PlacementAssessment | null = null
  readonly log: PlacementLogEntry[] = []

  constructor(
    private readonly params: PlacementParams & { placementHoldS: number },
    private readonly maxLog = 30,
    private readonly mirrored = true,
  ) {}

  /** Returns a new log entry if the hint has changed */
  update(landmarks: readonly Vec3[] | null, W: number, H: number, t: number): PlacementLogEntry | null {
    const a = assessPlacement(landmarks, W, H, this.params, this.mirrored)
    this.last = a
    const issue = a.issues[0] ?? 'ok'
    if (issue !== this.candidate) {
      this.candidate = issue
      this.candidateSince = t
    }
    // the first assessment is shown immediately; afterwards — after the hold time
    const stable = this.current === null || t - this.candidateSince >= this.params.placementHoldS
    if (!stable || issue === this.current) return null
    this.current = issue
    const entry: PlacementLogEntry = { t, issue, text: PLACEMENT_TEXTS[issue] }
    this.log.push(entry)
    if (this.log.length > this.maxLog) this.log.shift()
    return entry
  }

  reset() {
    this.candidate = null
    this.current = null
    this.last = null
    this.log.length = 0
  }
}
