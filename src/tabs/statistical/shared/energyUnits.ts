import { K_B } from '../../../physics/constants'

export type EnergyUnit = 'eps' | 'meV' | 'kT'

export const MEV_J = 1.602176634e-22

/** τ = k_BT/ε (ε는 meV) */
export const tauFrom = (T: number, epsMeV: number): number => (K_B * T) / (epsMeV * MEV_J)

/** ε 단위 에너지를 선택한 단위로 바꾼다 */
export function convertEnergy(E: number, unit: EnergyUnit, epsMeV: number, tau: number): number {
  switch (unit) {
    case 'eps':
      return E
    case 'meV':
      return E * epsMeV
    case 'kT':
      return E / tau
  }
}

export const UNIT_LABEL: Record<EnergyUnit, string> = { eps: 'ε', meV: 'meV', kT: 'k_BT' }

export const UNIT_OPTIONS: { value: EnergyUnit; label: string }[] = [
  { value: 'eps', label: 'ε 단위' },
  { value: 'meV', label: 'meV' },
  { value: 'kT', label: 'k_BT 단위' },
]
