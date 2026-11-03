import { lnFactorial } from '../special'

/** 시드를 줄 수 있는 의사난수 생성기 (mulberry32) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * N개의 입자가 에너지 양자를 주고받는 시뮬레이션.
 * 매 스텝 무작위로 두 입자 i, j를 골라 i가 양자를 가지고 있으면 하나를 j에게 준다 (총에너지 보존).
 */
export class EnergyExchange {
  readonly N: number
  readonly total: number
  readonly energies: Int32Array
  /** counts[k] = 에너지가 k인 입자 수 */
  counts: number[]
  steps = 0
  private rand: () => number

  constructor(N: number, initialEnergy: number, rand: () => number = Math.random) {
    if (!Number.isInteger(N) || N < 2) throw new RangeError('N은 2 이상의 정수여야 합니다')
    if (!Number.isInteger(initialEnergy) || initialEnergy < 0) throw new RangeError('초기 에너지는 0 이상의 정수여야 합니다')
    this.N = N
    this.total = N * initialEnergy
    this.energies = new Int32Array(N).fill(initialEnergy)
    this.counts = new Array(initialEnergy + 1).fill(0)
    this.counts[initialEnergy] = N
    this.rand = rand
  }

  step(count = 1) {
    const { energies, counts, N, rand } = this
    for (let s = 0; s < count; s++) {
      const i = (rand() * N) | 0
      const j = (rand() * N) | 0
      if (i === j || energies[i] === 0) continue
      const ei = energies[i]--
      const ej = energies[j]++
      counts[ei]--
      counts[ei - 1]++
      counts[ej]--
      if (ej + 1 >= counts.length) counts.push(0)
      counts[ej + 1]++
    }
    this.steps += count
  }

  /** 현재 에너지 분포 {n_k}를 만드는 미시상태 수 ln[N! / Π n_k!] */
  lnOmegaOfDistribution(): number {
    return lnFactorial(this.N) - this.counts.reduce((s, n) => s + lnFactorial(n), 0)
  }

  meanEnergy(): number {
    return this.total / this.N
  }
}

/**
 * 평균 에너지 a(양자 수)인 평형 분포 — 이산 볼츠만(기하) 분포
 * p_k = (1/(1+a)) (a/(1+a))^k = (1 − e^(−1/τ)) e^(−k/τ)
 */
export function geometricDistribution(mean: number, kMax: number): number[] {
  if (mean === 0) return Array.from({ length: kMax + 1 }, (_, k) => (k === 0 ? 1 : 0))
  const r = mean / (1 + mean)
  return Array.from({ length: kMax + 1 }, (_, k) => (1 - r) * Math.pow(r, k))
}

/** 평균 에너지 a에 해당하는 온도 τ = k_BT/ε = 1 / ln(1 + 1/a) */
export const exchangeTemperature = (mean: number): number => 1 / Math.log1p(1 / mean)

/** 평형 분포의 ln Ω 근사 (스털링): N[(1+a)ln(1+a) − a ln a] */
export function equilibriumLnOmega(N: number, mean: number): number {
  if (mean === 0) return 0
  return N * ((1 + mean) * Math.log1p(mean) - mean * Math.log(mean))
}
