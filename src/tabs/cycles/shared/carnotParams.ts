import { num, oneOf, useQueryRecord } from '../../../hooks/useQueryState'
import type { DegreesOfFreedom } from '../../../physics/internalEnergy'

export interface CarnotParams {
  f: DegreesOfFreedom
  n: number
  Th: number
  Tc: number
  /** [L] */
  V1: number
  ratio: number
}

export const DEFAULT_CARNOT: CarnotParams = { f: 3, n: 1, Th: 600, Tc: 300, V1: 5, ratio: 2 }

export const T_MIN = 200
export const T_MAX = 1200

/** T_h − T_c 최소 간격 [K] */
export const T_GAP = 10

const CARNOT_CODECS = {
  f: oneOf([3, 5] as const),
  n: num(0.2, 3),
  Th: num(T_MIN + T_GAP, T_MAX),
  Tc: num(T_MIN, T_MAX - T_GAP),
  V1: num(1, 10),
  ratio: num(1.2, 5),
}

/** URL로 T_h ≤ T_c가 들어와도 T_h > T_c가 되도록 맞춘다 */
const keepOrder = (p: CarnotParams): CarnotParams => ({ ...p, Tc: Math.min(p.Tc, p.Th - T_GAP) })

/** 카르노 매개변수 상태 (URL 쿼리 f, n, Th, Tc, V1, ratio와 연결) */
export function useCarnotParams(def: CarnotParams = DEFAULT_CARNOT) {
  return useQueryRecord<CarnotParams>(def, CARNOT_CODECS, keepOrder)
}
