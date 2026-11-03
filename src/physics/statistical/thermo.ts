import { boltzmannProbabilities, lnPartition } from './boltzmann'
import type { EnergyLevel } from './levels'

/** 입자 하나당 거시량. 에너지는 ε, 엔트로피·열용량은 k_B 단위, τ = k_BT/ε */
export interface ThermoQuantities {
  tau: number
  lnZ: number
  /** U = −∂ln Z/∂β = ⟨E⟩ */
  U: number
  /** C_v = ∂U/∂T = (⟨E²⟩ − ⟨E⟩²)/τ² */
  Cv: number
  /** S = k_B ln Z + U/T */
  S: number
  /** F = −k_BT ln Z */
  F: number
}

export function thermoQuantities(levels: EnergyLevel[], tau: number): ThermoQuantities {
  const p = boltzmannProbabilities(levels, tau)
  const lnZ = lnPartition(levels, tau)
  // 평균 에너지는 최저 준위 기준으로 계산해 분산의 상쇄 오차를 줄인다
  const Emin = Math.min(...levels.map((l) => l.E))
  let m1 = 0
  let m2 = 0
  levels.forEach((l, i) => {
    const e = l.E - Emin
    m1 += p[i] * e
    m2 += p[i] * e * e
  })
  const U = m1 + Emin
  const variance = Math.max(m2 - m1 * m1, 0)
  return { tau, lnZ, U, Cv: variance / (tau * tau), S: lnZ + U / tau, F: -tau * lnZ }
}

export function thermoCurve(levels: EnergyLevel[], taus: number[]): ThermoQuantities[] {
  return taus.map((t) => thermoQuantities(levels, t))
}

// ── 해석해 (검증·비교용) ───────────────────────────────

/** 조화 진동자 (영점 에너지 제외) U = 1/(e^(1/τ) − 1) */
export const harmonicU = (tau: number): number => 1 / Math.expm1(1 / tau)

/** 2준위계 (0, ε) U = 1/(e^(1/τ) + 1) */
export const twoLevelU = (tau: number): number => 1 / (Math.exp(1 / tau) + 1)

/** 2준위계 열용량 (쇼트키) C = (1/τ)² e^(1/τ) / (1 + e^(1/τ))² */
export function twoLevelCv(tau: number): number {
  const x = 1 / tau
  const e = Math.exp(-x) // 넘침 방지를 위해 e^(−x)로 쓴다
  return (x * x * e) / ((1 + e) * (1 + e))
}
