/**
 * Percentile with linear interpolation per the NIST/SEMATECH e-Handbook of Statistical Methods,
 * sec. 7.2.6.2 "Percentiles" (section "Calibrating the metrics to the patient's hand").
 *
 * Rank p(N + 1) in the sorted sample; linear interpolation between adjacent elements;
 * for rank ≤ 1 — the smallest element, for rank ≥ N — the largest.
 *
 * @param values sample (not necessarily sorted)
 * @param p fraction, 0..1 (e.g. 0.05 for the 5th percentile)
 * @returns null for an empty sample
 */
export function percentile(values: readonly number[], p: number): number | null {
  const n = values.length
  if (n === 0) return null
  const y = [...values].sort((a, b) => a - b)
  const rank = p * (n + 1)
  if (rank <= 1) return y[0]
  if (rank >= n) return y[n - 1]
  const k = Math.floor(rank)
  const frac = rank - k
  return y[k - 1] + frac * (y[k] - y[k - 1])
}
