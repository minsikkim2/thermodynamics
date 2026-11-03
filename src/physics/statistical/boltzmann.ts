import { assertPositive } from '../constants'
import type { EnergyLevel } from './levels'

// τ = k_BT / ε (무차원 온도). 에너지는 ε 단위.

/** 각 준위의 ln[g_i e^(−(E_i − E_min)/τ)] — 최저 에너지를 기준으로 빼서 넘침을 막는다 */
function logWeights(levels: EnergyLevel[], tau: number): { logw: number[]; Emin: number } {
  assertPositive('τ', tau)
  if (levels.length === 0) throw new RangeError('준위가 하나 이상 있어야 합니다')
  const Emin = Math.min(...levels.map((l) => l.E))
  return { logw: levels.map((l) => Math.log(l.g) - (l.E - Emin) / tau), Emin }
}

/** ln Z, Z = Σ g_i e^(−E_i/τ) */
export function lnPartition(levels: EnergyLevel[], tau: number): number {
  const { logw, Emin } = logWeights(levels, tau)
  const max = Math.max(...logw)
  const sum = logw.reduce((s, x) => s + Math.exp(x - max), 0)
  return max + Math.log(sum) - Emin / tau
}

/** 점유 확률 p_i = g_i e^(−E_i/τ) / Z */
export function boltzmannProbabilities(levels: EnergyLevel[], tau: number): number[] {
  const { logw } = logWeights(levels, tau)
  const max = Math.max(...logw)
  const w = logw.map((x) => Math.exp(x - max))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((x) => x / sum)
}

/** ln p_i (확률이 0으로 언더플로해도 유한한 값) */
export function lnBoltzmannProbabilities(levels: EnergyLevel[], tau: number): number[] {
  const { logw } = logWeights(levels, tau)
  const max = Math.max(...logw)
  const lnSum = max + Math.log(logw.reduce((s, x) => s + Math.exp(x - max), 0))
  return logw.map((x) => x - lnSum)
}

/** Z의 각 항 g_i e^(−(E_i − E_min)/τ) — "유효하게 접근 가능한 상태 수"에 대한 기여 */
export function partitionTerms(levels: EnergyLevel[], tau: number): number[] {
  return logWeights(levels, tau).logw.map((x) => Math.exp(x))
}
