import { describe, expect, it } from 'vitest'
import { bool, int, intList, num, oneOf } from './useQueryState'

describe('URL 쿼리 코덱', () => {
  it('num: 슬라이더 범위로 자르고 숫자가 아니면 기본값', () => {
    const c = num(50, 1000)
    expect(c.parse('300')).toBe(300)
    expect(c.parse('-5')).toBe(50) // T ≤ 0 같은 불가능한 값 차단
    expect(c.parse('99999')).toBe(1000)
    expect(c.parse('abc')).toBeUndefined()
    expect(c.parse('')).toBeUndefined()
    expect(c.format(0.1 + 0.2)).toBe('0.3')
  })
  it('int: 반올림', () => {
    expect(int(1, 10).parse('3.6')).toBe(4)
  })
  it('oneOf: 목록에 없는 값은 무시', () => {
    const c = oneOf([3, 5] as const)
    expect(c.parse('5')).toBe(5)
    expect(c.parse('4')).toBeUndefined()
  })
  it('bool, intList', () => {
    expect(bool.parse('1')).toBe(true)
    expect(bool.parse('0')).toBe(false)
    expect(bool.parse('x')).toBeUndefined()
    const g = intList(1, 20, 3)
    expect(g.parse('1,3,5')).toEqual([1, 3, 5])
    expect(g.parse('1,3')).toBeUndefined()
    expect(g.format([1, 3, 5])).toBe('1,3,5')
  })
})
