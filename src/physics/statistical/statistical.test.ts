import { describe, expect, it } from 'vitest'
import { K_B } from '../constants'
import { lnFactorial, lnGamma, logSumExp } from '../special'
import { boltzmannProbabilities, lnBoltzmannProbabilities, lnPartition, partitionTerms } from './boltzmann'
import {
  distributionWidth,
  einsteinLnOmega,
  einsteinOmega,
  enumerateMicrostates,
  twoSolids,
} from './combinatorics'
import {
  EnergyExchange,
  equilibriumLnOmega,
  exchangeTemperature,
  geometricDistribution,
  mulberry32,
} from './exchange'
import { presetLevels, type LevelPreset } from './levels'
import { GASES, characteristicSpeeds, maxwellSpeedPdf, moleculeMass } from './maxwell'
import { harmonicU, thermoQuantities, twoLevelCv, twoLevelU } from './thermo'

describe('특수 함수', () => {
  it('lnGamma: 정수에서 ln (n−1)!, 반정수에서 √π', () => {
    expect(lnGamma(1)).toBeCloseTo(0, 12)
    expect(lnGamma(6)).toBeCloseTo(Math.log(120), 12)
    expect(lnGamma(0.5)).toBeCloseTo(0.5 * Math.log(Math.PI), 12)
    expect(lnGamma(0.1)).toBeCloseTo(2.252712651734206, 10)
  })

  it('큰 팩토리얼도 넘치지 않는다 (스털링 근사와 비교)', () => {
    const n = 1e6
    const stirling = n * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI * n)
    expect(lnFactorial(n) / stirling).toBeCloseTo(1, 10)
    expect(Number.isFinite(lnFactorial(1e7))).toBe(true)
  })

  it('logSumExp는 큰 지수에서도 안정적', () => {
    expect(logSumExp([1000, 1000])).toBeCloseTo(1000 + Math.LN2, 12)
    expect(logSumExp([-1000, -1000])).toBeCloseTo(-1000 + Math.LN2, 12)
  })
})

describe('아인슈타인 고체', () => {
  it('Ω(3, 4) = 15, Ω(N, 0) = 1, 직접 계산과 일치', () => {
    expect(einsteinOmega(3, 4)).toBe(15)
    expect(einsteinOmega(10, 0)).toBe(1)
    // (q+N−1)! / (q!(N−1)!) = 13!/(8! 5!) = 1287
    expect(einsteinOmega(6, 8)).toBe(1287)
    expect(einsteinLnOmega(300, 200)).toBeCloseTo(lnFactorial(499) - lnFactorial(200) - lnFactorial(299), 8)
  })

  it('미시상태 나열 개수 = Ω, 모든 상태의 양자 합 = q, 중복 없음', () => {
    const states = enumerateMicrostates(3, 4)!
    expect(states).toHaveLength(15)
    for (const s of states) expect(s.reduce((a, b) => a + b, 0)).toBe(4)
    expect(new Set(states.map((s) => s.join(','))).size).toBe(15)
    expect(enumerateMicrostates(10, 10)).toBeNull()
  })

  it('두 고체: 확률 합 = 1, 봉우리에서 ∂lnΩ_A/∂q_A ≈ ∂lnΩ_B/∂q_B', () => {
    const r = twoSolids(300, 200, 100)
    expect(r.points.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(1, 12)
    expect(r.peakQA).toBeGreaterThan(55)
    expect(r.peakQA).toBeLessThan(65)
    expect(Math.abs(r.slopeA - r.slopeB) / r.slopeA).toBeLessThan(0.03)
  })

  it('N이 커질수록 봉우리(상대 폭)가 날카로워진다', () => {
    const rel = (N: number, q: number) => distributionWidth(twoSolids(N, N, q).points) / q
    expect(rel(100, 100)).toBeLessThan(rel(10, 10))
    expect(rel(1000, 1000)).toBeLessThan(rel(100, 100))
  })
})

describe('볼츠만 분포', () => {
  const presets: LevelPreset[] = ['harmonic', 'twoLevel', 'rotor']
  const taus = [0.01, 0.1, 0.5, 1, 3, 30, 1e4]

  for (const preset of presets) {
    it(`${preset}: 모든 온도에서 확률 합 = 1이고 유한`, () => {
      const levels = presetLevels(preset, 12)
      for (const tau of taus) {
        const p = boltzmannProbabilities(levels, tau)
        expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
        expect(p.every(Number.isFinite)).toBe(true)
        expect(Number.isFinite(lnPartition(levels, tau))).toBe(true)
        expect(lnBoltzmannProbabilities(levels, tau).every(Number.isFinite)).toBe(true)
      }
    })
  }

  it('T → 0이면 바닥 상태 확률 → 1, T → ∞이면 비축퇴 준위가 균등', () => {
    const levels = presetLevels('harmonic', 5)
    expect(boltzmannProbabilities(levels, 0.01)[0]).toBeCloseTo(1, 12)
    for (const p of boltzmannProbabilities(levels, 1e6)) expect(p).toBeCloseTo(0.2, 5)
  })

  it('T → ∞이면 축퇴 준위의 확률은 g에 비례', () => {
    const levels = presetLevels('rotor', 4) // g = 1, 3, 5, 7
    const p = boltzmannProbabilities(levels, 1e7)
    expect(p[3] / p[0]).toBeCloseTo(7, 4)
  })

  it('ln(p_i/g_i)는 E_i에 대해 기울기 −1/τ인 직선', () => {
    const levels = presetLevels('rotor', 8)
    const tau = 4
    const lnp = lnBoltzmannProbabilities(levels, tau)
    const y = lnp.map((v, i) => v - Math.log(levels[i].g))
    for (let i = 1; i < levels.length; i++) {
      expect((y[i] - y[0]) / (levels[i].E - levels[0].E)).toBeCloseTo(-1 / tau, 10)
    }
  })

  it('회전 준위: 축퇴도 때문에 J > 0에서 점유가 최대가 될 수 있다', () => {
    const levels = presetLevels('rotor', 15)
    const p = boltzmannProbabilities(levels, 20)
    const argmax = p.indexOf(Math.max(...p))
    expect(argmax).toBeGreaterThan(0)
  })

  it('Z 항의 합 = e^(ln Z) (E_min = 0일 때)', () => {
    const levels = presetLevels('harmonic', 30)
    const sum = partitionTerms(levels, 2).reduce((a, b) => a + b, 0)
    expect(Math.log(sum)).toBeCloseTo(lnPartition(levels, 2), 12)
  })
})

describe('분배함수로부터 거시량', () => {
  const harmonic = presetLevels('harmonic', 400)
  const twoLevel = presetLevels('twoLevel', 2)

  it('조화 진동자 U = 1/(e^(1/τ) − 1), 고온에서 U ≈ τ (k_BT)', () => {
    for (const tau of [0.2, 1, 5]) {
      expect(thermoQuantities(harmonic, tau).U).toBeCloseTo(harmonicU(tau), 9)
    }
    const hot = thermoQuantities(harmonic, 20)
    expect(hot.U / 20).toBeCloseTo(1, 1) // U = τ − 1/2 + …
    expect(hot.Cv).toBeCloseTo(1, 2) // C_v → k_B
  })

  it('2준위계: U 해석해와 쇼트키 봉우리 τ ≈ 0.417', () => {
    expect(thermoQuantities(twoLevel, 0.7).U).toBeCloseTo(twoLevelU(0.7), 12)
    let best = { tau: 0, c: 0 }
    for (let tau = 0.05; tau < 3; tau += 0.001) {
      const c = thermoQuantities(twoLevel, tau).Cv
      expect(c).toBeCloseTo(twoLevelCv(tau), 10)
      if (c > best.c) best = { tau, c }
    }
    expect(best.tau).toBeCloseTo(0.417, 2)
    expect(best.c).toBeCloseTo(0.439, 3)
  })

  it('C_v = dU/dτ (수치 미분), S = ln Z + U/τ, F = U − τS', () => {
    const levels = presetLevels('rotor', 30)
    for (const tau of [0.3, 1, 4]) {
      const h = 1e-4
      const dU = (thermoQuantities(levels, tau + h).U - thermoQuantities(levels, tau - h).U) / (2 * h)
      const q = thermoQuantities(levels, tau)
      expect(q.Cv).toBeCloseTo(dU, 5)
      expect(q.F).toBeCloseTo(q.U - tau * q.S, 10)
      // S = −∂F/∂τ
      const dF = (thermoQuantities(levels, tau + h).F - thermoQuantities(levels, tau - h).F) / (2 * h)
      expect(q.S).toBeCloseTo(-dF, 5)
    }
  })

  it('T → 0에서 S → 0 (비축퇴 바닥 상태)', () => {
    expect(thermoQuantities(harmonic, 0.02).S).toBeCloseTo(0, 10)
  })
})

describe('에너지 교환 시뮬레이션', () => {
  it('총에너지가 보존되고 분포의 ln Ω가 0에서 증가', () => {
    const sim = new EnergyExchange(500, 3, mulberry32(42))
    expect(sim.lnOmegaOfDistribution()).toBe(0)
    for (let i = 0; i < 50; i++) {
      sim.step(1000)
      expect(sim.energies.reduce((a, b) => a + b, 0)).toBe(1500)
      expect(sim.counts.reduce((a, b) => a + b, 0)).toBe(500)
    }
    expect(sim.lnOmegaOfDistribution()).toBeGreaterThan(0.9 * equilibriumLnOmega(500, 3) - 50)
  })

  it('충분히 돌리면 기하(볼츠만) 분포에 수렴', () => {
    const N = 2000
    const sim = new EnergyExchange(N, 2, mulberry32(7))
    sim.step(400_000)
    const theory = geometricDistribution(2, 6)
    for (let k = 0; k <= 4; k++) {
      expect(Math.abs(sim.counts[k] / N - theory[k])).toBeLessThan(0.03)
    }
  })

  it('이론 분포: 합 → 1, 평균 = a, 온도 τ = 1/ln(1+1/a)', () => {
    const p = geometricDistribution(3, 400)
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
    expect(p.reduce((s, x, k) => s + k * x, 0)).toBeCloseTo(3, 8)
    const tau = exchangeTemperature(3)
    expect(p[1] / p[0]).toBeCloseTo(Math.exp(-1 / tau), 12)
  })

  it('평형 ln Ω 근사는 전체 Ω(N, q)의 로그와 같은 크기 (큰 N)', () => {
    const N = 2000
    expect(equilibriumLnOmega(N, 3) / einsteinLnOmega(N, 3 * N)).toBeCloseTo(1, 2)
  })
})

describe('맥스웰-볼츠만 속력 분포', () => {
  const n2 = moleculeMass(GASES.find((g) => g.id === 'n2')!.molarMass)

  it('f(v)의 적분 = 1', () => {
    let sum = 0
    const dv = 0.5
    for (let v = 0; v < 4000; v += dv) sum += maxwellSpeedPdf(v + dv / 2, n2, 300) * dv
    expect(sum).toBeCloseTo(1, 6)
  })

  it('최빈 < 평균 < rms, N₂ 300 K의 rms ≈ 517 m/s', () => {
    const s = characteristicSpeeds(n2, 300)
    expect(s.mostProbable).toBeLessThan(s.mean)
    expect(s.mean).toBeLessThan(s.rms)
    expect(s.rms).toBeCloseTo(517, -1)
    expect(s.rms).toBeCloseTo(Math.sqrt((3 * K_B * 300) / n2), 9)
  })

  it('최빈 속력에서 f(v)가 최대', () => {
    const vp = characteristicSpeeds(n2, 500).mostProbable
    const f = (v: number) => maxwellSpeedPdf(v, n2, 500)
    expect(f(vp)).toBeGreaterThan(f(vp * 0.98))
    expect(f(vp)).toBeGreaterThan(f(vp * 1.02))
  })
})
