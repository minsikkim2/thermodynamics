import { lnGamma, logSumExp } from '../special'

// 아인슈타인 고체: N개의 진동자에 크기 ε인 에너지 양자 q개를 나눠 담는다.

function checkSolid(N: number, q: number) {
  if (!(N >= 1) || !Number.isInteger(N)) throw new RangeError('N은 1 이상의 정수여야 합니다')
  if (!(q > -1)) throw new RangeError('q는 −1보다 커야 합니다')
}

/**
 * ln Ω(N, q) = ln[(q + N − 1)! / (q! (N − 1)!)]
 * log-gamma로 계산하므로 q는 연속값도 허용한다 (미분용).
 */
export function einsteinLnOmega(N: number, q: number): number {
  checkSolid(N, q)
  return lnGamma(q + N) - lnGamma(q + 1) - lnGamma(N)
}

/** Ω(N, q) (작은 값 표시용, 크면 Infinity) */
export const einsteinOmega = (N: number, q: number): number => Math.round(Math.exp(einsteinLnOmega(N, q)))

/** ∂ln Ω/∂q (중앙 차분). 1/(k_BT) · ε 와 같다 */
export function einsteinLnOmegaSlope(N: number, q: number): number {
  const h = 0.5
  return einsteinLnOmega(N, q + h) - einsteinLnOmega(N, q - h)
}

/**
 * 모든 미시상태(각 진동자의 양자 수 배열)를 나열한다.
 * 개수가 limit을 넘으면 null (화면에 다 그릴 수 없음).
 */
export function enumerateMicrostates(N: number, q: number, limit = 300): number[][] | null {
  checkSolid(N, q)
  if (einsteinOmega(N, q) > limit) return null
  const out: number[][] = []
  const current = new Array<number>(N).fill(0)
  const fill = (i: number, left: number) => {
    if (i === N - 1) {
      current[i] = left
      out.push([...current])
      return
    }
    for (let k = left; k >= 0; k--) {
      current[i] = k
      fill(i + 1, left - k)
    }
  }
  fill(0, q)
  return out
}

export interface TwoSolidPoint {
  qA: number
  lnOmegaA: number
  lnOmegaB: number
  /** ln(Ω_A · Ω_B) */
  lnOmega: number
  /** 이 거시상태가 될 확률 = Ω_AΩ_B / Σ Ω_AΩ_B */
  probability: number
}

export interface TwoSolidResult {
  points: TwoSolidPoint[]
  /** 확률이 가장 큰 q_A */
  peakQA: number
  /** 봉우리 위치의 ∂ln Ω_A/∂q_A, ∂ln Ω_B/∂q_B */
  slopeA: number
  slopeB: number
  /** 전체 미시상태 수 ln Σ Ω_AΩ_B */
  lnOmegaTotal: number
}

/** 두 아인슈타인 고체 A(N_A), B(N_B)가 전체 q개의 양자를 나눠 가질 때 */
export function twoSolids(NA: number, NB: number, qTotal: number): TwoSolidResult {
  if (!Number.isInteger(qTotal) || qTotal < 0) throw new RangeError('전체 양자 수는 0 이상의 정수여야 합니다')
  const raw = Array.from({ length: qTotal + 1 }, (_, qA) => {
    const lnOmegaA = einsteinLnOmega(NA, qA)
    const lnOmegaB = einsteinLnOmega(NB, qTotal - qA)
    return { qA, lnOmegaA, lnOmegaB, lnOmega: lnOmegaA + lnOmegaB }
  })
  const lnOmegaTotal = logSumExp(raw.map((p) => p.lnOmega))
  const points = raw.map((p) => ({ ...p, probability: Math.exp(p.lnOmega - lnOmegaTotal) }))
  const peak = points.reduce((best, p) => (p.probability > best.probability ? p : best), points[0])
  return {
    points,
    peakQA: peak.qA,
    slopeA: einsteinLnOmegaSlope(NA, peak.qA),
    slopeB: einsteinLnOmegaSlope(NB, qTotal - peak.qA),
    lnOmegaTotal,
  }
}

/** 확률 분포의 표준편차 (봉우리 폭) */
export function distributionWidth(points: TwoSolidPoint[]): number {
  const mean = points.reduce((s, p) => s + p.qA * p.probability, 0)
  const varq = points.reduce((s, p) => s + (p.qA - mean) ** 2 * p.probability, 0)
  return Math.sqrt(varq)
}
