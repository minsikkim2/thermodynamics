// 에너지는 ε 단위(준위 간격 또는 회전 상수)로 나타낸다.

export interface EnergyLevel {
  /** 에너지 [ε] */
  E: number
  /** 축퇴도 */
  g: number
  label: string
}

export type LevelPreset = 'harmonic' | 'twoLevel' | 'rotor'

export const PRESET_INFO: Record<LevelPreset, { name: string; description: string }> = {
  harmonic: { name: '등간격 (조화 진동자)', description: 'E_n = nε, g_n = 1' },
  twoLevel: { name: '2준위계', description: 'E = 0, ε, g = 1' },
  rotor: { name: '회전 준위', description: 'E_J = J(J+1)ε, g_J = 2J+1' },
}

/** 프리셋 준위 구조. count는 준위 개수 (2준위계는 무시) */
export function presetLevels(preset: LevelPreset, count: number): EnergyLevel[] {
  switch (preset) {
    case 'harmonic':
      return Array.from({ length: count }, (_, n) => ({ E: n, g: 1, label: `n=${n}` }))
    case 'twoLevel':
      return [
        { E: 0, g: 1, label: '바닥' },
        { E: 1, g: 1, label: '들뜬' },
      ]
    case 'rotor':
      return Array.from({ length: count }, (_, J) => ({ E: J * (J + 1), g: 2 * J + 1, label: `J=${J}` }))
  }
}

/** 모든 축퇴도를 g로 바꾼 준위 목록 */
export const withDegeneracy = (levels: EnergyLevel[], g: (level: EnergyLevel, i: number) => number) =>
  levels.map((l, i) => ({ ...l, g: g(l, i) }))
