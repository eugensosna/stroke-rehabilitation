/**
 * Adaptation of exercise difficulty (section "Adaptation of exercise difficulty").
 */
import type { LevelParams } from './config'

/** Clamp the level to [L_min; L_max] */
export function clampLevel(L: number, p: Pick<LevelParams, 'Lmin' | 'Lmax'>): number {
  return Math.min(p.Lmax, Math.max(p.Lmin, Math.round(L)))
}

/** Goal threshold θ_g(L) = θ_g,1 + (L − 1)·Δθ, at most 1 (goal threshold formula) */
export function thetaG(L: number, p: LevelParams): number {
  return Math.min(1, p.thetaG1 + (L - 1) * p.dTheta)
}

/** Hold time t_h(L) = t_h,1 + (L − 1)·Δt_h, s */
export function tHold(L: number, p: LevelParams): number {
  return Math.max(0, p.tHold1 + (L - 1) * p.dTHold)
}

/** Allowed attempt time T_max(L) = T_max,1 − (L − 1)·ΔT, at least T_max,min, s */
export function tMax(L: number, p: LevelParams): number {
  return Math.max(p.tMaxMin, p.tMax1 - (L - 1) * p.dTMax)
}

/** State machine parameters for level L */
export interface LevelThresholds {
  level: number
  thetaG: number
  tHold: number
  tMax: number
}

/** State machine thresholds at level L */
export function levelThresholds(L: number, p: LevelParams): LevelThresholds {
  return { level: L, thetaG: thetaG(L, p), tHold: tHold(L, p), tMax: tMax(L, p) }
}

/**
 * The "two up — one down" rule (level change formula):
 * L_{n+1} = min(L_max, max(L_min, L_n + r_n·r_{n−1}·δ(L_n, L_{n−1}) − (1 − r_n))).
 * @param Ln level of the n-th attempt
 * @param rn result of the n-th attempt (true — successful)
 * @param prev previous attempt (level and result) or null for the first attempt
 */
export function nextLevel(
  Ln: number,
  rn: boolean,
  prev: { level: number; success: boolean } | null,
  p: Pick<LevelParams, 'Lmin' | 'Lmax'>,
): number {
  const r = rn ? 1 : 0
  const r1 = prev?.success ? 1 : 0
  const delta = prev && prev.level === Ln ? 1 : 0
  return clampLevel(Ln + r * r1 * delta - (1 - r), p)
}

/** Level of the first attempt of the next session: the last level reached − 1, within [L_min; L_max] */
export function sessionStartLevel(lastLevel: number | null | undefined, p: Pick<LevelParams, 'Lmin' | 'Lmax'>): number {
  if (lastLevel === null || lastLevel === undefined) return p.Lmin
  return clampLevel(lastLevel - 1, p)
}

/**
 * Difficulty level staircase: stores the attempt history and applies the "two up — one down" rule.
 */
export class Staircase {
  private prev: { level: number; success: boolean } | null = null
  private current: number

  constructor(
    startLevel: number,
    private readonly params: Pick<LevelParams, 'Lmin' | 'Lmax'>,
  ) {
    this.current = clampLevel(startLevel, params)
  }

  /** Current level L_n */
  get level(): number {
    return this.current
  }

  /**
   * Result of an attempt at the current level.
   * @returns level of the next attempt
   */
  record(success: boolean): number {
    const Ln = this.current
    this.current = nextLevel(Ln, success, this.prev, this.params)
    this.prev = { level: Ln, success }
    return this.current
  }
}
