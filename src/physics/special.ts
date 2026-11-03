// Lanczos 근사 계수 (g = 7, n = 9)
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
]

/**
 * ln Γ(x) (x > 0). 큰 팩토리얼을 직접 계산하면 넘치므로 로그로 다룬다.
 * 정수 n에 대해 ln n! = lnGamma(n + 1).
 */
export function lnGamma(x: number): number {
  if (!(x > 0)) throw new RangeError('lnGamma는 x > 0에서만 정의합니다')
  if (x < 0.5) {
    // 반사 공식 Γ(x)Γ(1−x) = π / sin(πx)
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x)
  }
  const z = x - 1
  let a = LANCZOS[0]
  const t = z + 7.5
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i)
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a)
}

/** ln n! (n은 0 이상의 정수) */
export function lnFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n은 0 이상의 정수여야 합니다')
  return n < 2 ? 0 : lnGamma(n + 1)
}

/** ln Σ exp(xᵢ) — 가장 큰 항을 빼고 더해 넘침을 막는다 */
export function logSumExp(xs: number[]): number {
  const max = Math.max(...xs)
  if (!Number.isFinite(max)) return max
  let sum = 0
  for (const x of xs) sum += Math.exp(x - max)
  return max + Math.log(sum)
}
