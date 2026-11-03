import { K_B, assertPositive, linspace } from '../constants'

/** 원자 질량 단위 [kg] */
export const AMU = 1.6605390666e-27

export interface GasSpecies {
  id: string
  name: string
  formula: string
  /** 몰질량 [g/mol] = 분자 질량 [u] */
  molarMass: number
}

export const GASES: GasSpecies[] = [
  { id: 'he', name: '헬륨', formula: 'He', molarMass: 4.0026 },
  { id: 'ne', name: '네온', formula: 'Ne', molarMass: 20.18 },
  { id: 'n2', name: '질소', formula: 'N₂', molarMass: 28.014 },
  { id: 'o2', name: '산소', formula: 'O₂', molarMass: 31.998 },
  { id: 'ar', name: '아르곤', formula: 'Ar', molarMass: 39.948 },
  { id: 'co2', name: '이산화탄소', formula: 'CO₂', molarMass: 44.009 },
]

export const moleculeMass = (molarMass: number): number => molarMass * AMU

/** f(v) = 4π (m/2πk_BT)^(3/2) v² e^(−mv²/2k_BT) [s/m] */
export function maxwellSpeedPdf(v: number, m: number, T: number): number {
  assertPositive('m', m)
  assertPositive('T', T)
  if (v < 0) return 0
  const a = m / (2 * K_B * T)
  return 4 * Math.PI * Math.pow(a / Math.PI, 1.5) * v * v * Math.exp(-a * v * v)
}

export interface CharacteristicSpeeds {
  /** 최빈 속력 √(2k_BT/m) */
  mostProbable: number
  /** 평균 속력 √(8k_BT/πm) */
  mean: number
  /** 제곱평균제곱근 속력 √(3k_BT/m) */
  rms: number
}

export function characteristicSpeeds(m: number, T: number): CharacteristicSpeeds {
  assertPositive('m', m)
  assertPositive('T', T)
  const kTm = (K_B * T) / m
  return { mostProbable: Math.sqrt(2 * kTm), mean: Math.sqrt((8 * kTm) / Math.PI), rms: Math.sqrt(3 * kTm) }
}

export function maxwellCurve(m: number, T: number, vMax: number, count = 120) {
  return linspace(0, vMax, count).map((v) => ({ v, f: maxwellSpeedPdf(v, m, T) }))
}
