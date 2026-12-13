// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import App from './App'
import { sections } from './tabs/basics/sections'
import { sections as cycleSections } from './tabs/cycles/sections'
import { sections as statSections } from './tabs/statistical/sections'

/** 모든 탭과 섹션이 런타임 오류 없이 렌더되는지 확인하는 스모크 테스트 */
beforeAll(() => {
  // jsdom에 없는 브라우저 API
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never
})

afterEach(cleanup)

async function renderAt(path: string) {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  // lazy 컴포넌트 로딩 대기
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50))
  })
  const calls = errors.mock.calls.map((c) => String(c[0]))
  errors.mockRestore()
  return calls
}

describe('스모크: 라우팅과 섹션 렌더', () => {
  it('루트는 첫 탭의 첫 섹션으로 이동한다', async () => {
    await renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: sections[0].title })).toBeTruthy()
  })

  for (const s of sections) {
    it(`/basics/${s.id} 렌더`, async () => {
      const errors = await renderAt(`/basics/${s.id}`)
      expect(await screen.findByRole('heading', { level: 1, name: s.title })).toBeTruthy()
      expect(errors.filter((e) => !e.includes('width(0) and height(0)'))).toEqual([])
    })
  }

  for (const [tab, list] of [['cycles', cycleSections], ['statistical', statSections]] as const) {
    for (const s of list) {
      it(`/${tab}/${s.id} 렌더`, async () => {
        const errors = await renderAt(`/${tab}/${s.id}`)
        expect(await screen.findByRole('heading', { level: 1, name: s.title })).toBeTruthy()
        expect(errors.filter((e) => !e.includes('width(0) and height(0)'))).toEqual([])
      })
    }
  }

  it('제2법칙 카드에서 카르노 섹션으로 가는 링크', async () => {
    await renderAt('/basics/laws')
    const link = await screen.findByRole('link', { name: /카르노 사이클을 단계별로/ })
    expect(link.getAttribute('href')).toBe('/cycles/carnot')
  })

  it('없어진 탭 주소는 첫 탭으로 이동', async () => {
    await renderAt('/chemical')
    expect((await screen.findAllByText('기본 개념')).length).toBeGreaterThan(0)
    expect(screen.queryByText('화학 열역학')).toBeNull()
    expect(screen.queryByText('이 탭은 준비 중입니다.')).toBeNull()
  })

  describe('URL 쿼리로 상태 재현', () => {
    it('카르노: T_c > T_h로 들어와도 T_h보다 낮게 맞춘다', async () => {
      await renderAt('/cycles/carnot?Th=700&Tc=900')
      // T_c = 690 K → η = 1 − 690/700 = 1.429 %
      expect((await screen.findAllByText('1.429')).length).toBeGreaterThan(0)
    })
    it('열과 일: 등압→등적 경로', async () => {
      await renderAt('/basics/heat-work?process=isobaricIsochoric')
      expect(await screen.findByText(/같은 시작·끝 상태를 잇는 등온 경로/)).toBeTruthy()
    })
    it('에너지 교환: 시드와 진행 횟수만큼 미리 진행', async () => {
      await renderAt('/statistical/exchange?N=200&seed=7&t=300')
      const label = await screen.findByText('입자당 교환 횟수')
      expect(label.parentElement?.textContent).toContain('300')
    })
  })
})
