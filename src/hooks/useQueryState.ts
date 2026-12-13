import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation } from 'react-router'

/**
 * URL 쿼리 문자열 ↔ 섹션 상태 연결.
 * 예: /cycles/carnot?Th=600&Tc=300&ratio=2 로 들어오면 그 값으로 시작하고,
 * 슬라이더를 움직이면 주소창의 쿼리도 함께 바뀐다(공유 링크·캡처 재현용).
 * 기본값과 같은 값은 주소에서 빼서 URL을 짧게 유지한다.
 */
export interface Codec<T> {
  /** 잘못된 값이면 undefined → 기본값 사용 */
  parse: (raw: string) => T | undefined
  format: (value: T) => string
}

/** 실수. URL로 물리적으로 불가능한 값(T ≤ 0 등)이 들어오지 않도록 슬라이더 범위로 자른다. */
export function num(min: number, max: number): Codec<number> {
  return {
    parse: (raw) => {
      const v = Number(raw)
      return raw.trim() !== '' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined
    },
    format: (v) => String(Number(v.toPrecision(10))),
  }
}

/** 정수 */
export function int(min: number, max: number): Codec<number> {
  const base = num(min, max)
  return {
    parse: (raw) => {
      const v = base.parse(raw)
      return v === undefined ? undefined : Math.round(v)
    },
    format: (v) => String(Math.round(v)),
  }
}

/** 정해진 값 중 하나 (문자열 또는 숫자) */
export function oneOf<T extends string | number>(values: readonly T[]): Codec<T> {
  return {
    parse: (raw) => values.find((v) => String(v) === raw),
    format: (v) => String(v),
  }
}

/** 정수 목록 (예: 축퇴도 g=1,3,5) */
export function intList(min: number, max: number, length: number): Codec<number[]> {
  const item = int(min, max)
  return {
    parse: (raw) => {
      const items = raw.split(',').map((x) => item.parse(x))
      if (items.length !== length || items.some((x) => x === undefined)) return undefined
      return items as number[]
    },
    format: (v) => v.join(','),
  }
}

export const bool: Codec<boolean> = {
  parse: (raw) => (raw === '1' || raw === 'true' ? true : raw === '0' || raw === 'false' ? false : undefined),
  format: (v) => (v ? '1' : '0'),
}

function parseParam<T>(search: string, key: string, def: T, codec: Codec<T>): T {
  const raw = new URLSearchParams(search).get(key)
  if (raw === null) return def
  const v = codec.parse(raw)
  return v === undefined ? def : v
}

/**
 * 주소창의 쿼리만 바꾼다. 화면 이동이 아니므로 react-router 내비게이션 대신
 * history.replaceState를 쓴다(뒤로 가기 기록이 쌓이지 않고 화면도 다시 그리지 않는다).
 * 브라우저는 replaceState를 너무 자주 부르면 막으므로(Safari: 30초에 100번) 모아서 한 번에 쓴다.
 */
const pending = new Map<string, string | null>()
let pendingPath: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null
const WRITE_DELAY = 250

function writeParam(key: string, value: string | null) {
  if (typeof window === 'undefined') return
  const path = window.location.pathname
  if (pendingPath !== path) pending.clear()
  pendingPath = path
  pending.set(key, value)
  if (timer === null) timer = setTimeout(flushQuery, WRITE_DELAY)
}

/** 모아 둔 쿼리 변경을 지금 주소창에 반영한다 (공유 링크를 복사하기 직전 등). */
export function flushQuery() {
  if (timer !== null) clearTimeout(timer)
  timer = null
  if (typeof window === 'undefined' || pending.size === 0) return
  // 그사이 다른 섹션으로 이동했다면 이전 섹션의 값은 버린다
  if (window.location.pathname === pendingPath) {
    const url = new URL(window.location.href)
    for (const [key, value] of pending) {
      if (value === null) url.searchParams.delete(key)
      else url.searchParams.set(key, value)
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
  }
  pending.clear()
}

/** useState와 같은 모양으로 쓰되, 값이 URL 쿼리 `key`와 연결된다. */
export function useQueryState<T>(key: string, def: T, codec: Codec<T>): [T, Dispatch<SetStateAction<T>>] {
  const { search } = useLocation()
  const [value, setValue] = useState<T>(() => parseParam(search, key, def, codec))
  // 주소에 직접 적어 준 값은 기본값과 같아도 남긴다 (슬라이드에 적어 둔 재현 링크가 그대로 보이도록)
  const [given] = useState(() => new URLSearchParams(search).has(key))
  const formatted = codec.format(value)
  // 그 밖에 기본값과 같은 값은 주소에서 뺀다 (배열처럼 매번 새로 만들어지는 값도 문자열로 비교)
  const encoded = !given && formatted === codec.format(def) ? null : formatted
  useEffect(() => writeParam(key, encoded), [key, encoded])
  return [value, setValue]
}

type Codecs<T> = { [K in keyof T]: Codec<T[K]> }

/**
 * 여러 값을 한 객체로 다루는 상태(예: 카르노 사이클 매개변수)를 URL과 연결한다.
 * normalize로 값 사이의 조건(T_h > T_c 등)을 맞춘다.
 */
export function useQueryRecord<T extends { [K in keyof T]: string | number | boolean }>(
  def: T,
  codecs: Codecs<T>,
  normalize: (v: T) => T = (v) => v,
): [T, Dispatch<SetStateAction<T>>] {
  const { search } = useLocation()
  const [value, setValue] = useState<T>(() => {
    const parsed = { ...def }
    for (const key of Object.keys(codecs) as (keyof T & string)[]) {
      parsed[key] = parseParam(search, key, def[key], codecs[key])
    }
    return normalize(parsed)
  })
  const [given] = useState(() => new URLSearchParams(search))
  const encoded = (Object.keys(codecs) as (keyof T & string)[]).map(
    (key) => [key, !given.has(key) && value[key] === def[key] ? null : codecs[key].format(value[key])] as const,
  )
  const signature = JSON.stringify(encoded)
  useEffect(() => {
    for (const [key, v] of JSON.parse(signature) as [string, string | null][]) writeParam(key, v)
  }, [signature])
  return [value, setValue]
}

/** 현재 상태를 담은 주소창 URL (공유 링크) */
export function currentShareUrl(): string {
  flushQuery()
  return window.location.href
}
