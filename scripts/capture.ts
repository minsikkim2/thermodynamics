/**
 * 포트폴리오용 화면 캡처.
 *
 *   npm run capture            (개발 서버가 없으면 직접 띄운다)
 *   CAPTURE_BASE=http://localhost:5173 npm run capture
 *
 * - 뷰포트 1600×900, deviceScaleFactor 2, 라이트 모드 고정
 * - 각 화면은 URL 쿼리로 상태를 재현한다 (시뮬레이션은 ?seed=…&t=… 로 정해진 스텝까지 진행)
 * - 결과: portfolio/images/*.png, portfolio/captured_values.json (화면에 찍힌 수치)
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'portfolio', 'images')
const VALUES_FILE = join(ROOT, 'portfolio', 'captured_values.json')
const BASE = process.env.CAPTURE_BASE ?? 'http://localhost:5173'
/** 배포된 웹앱 주소 (슬라이드에 적을 재현 링크용) */
const PUBLIC_BASE = 'https://minsikkim2.github.io/thermodynamics'

interface Shot {
  id: string
  /** 슬라이드에서 쓰는 설명 */
  title: string
  /** 앱 안의 경로 + 쿼리 (재현 URL) */
  path: string
  /** data-capture 이름. 없으면 화면(뷰포트) 전체 */
  capture?: string
  /** 화면 전체를 세로로 끝까지 */
  fullPage?: boolean
  /** 수치만 읽고 이미지는 저장하지 않는다 */
  valuesOnly?: boolean
}

const SHOTS: Shot[] = [
  // ── 개요 ──
  { id: '01_main', title: '메인 화면 전체 (기본 개념 · 이상기체)', path: '/basics/ideal-gas?seed=7', fullPage: true },
  { id: '02_tab_basics', title: '기본 개념 탭 첫 화면', path: '/basics/ideal-gas?seed=7' },
  { id: '03_tab_cycles', title: '열기관과 사이클 탭 첫 화면', path: '/cycles/carnot?Th=600&Tc=300&ratio=2' },
  { id: '04_tab_statistical', title: '통계열역학 탭 첫 화면', path: '/statistical/microstates?N=3&q=4' },

  // ── 기본 개념 ──
  {
    id: '05_path_isothermal',
    title: '같은 시작·끝 상태 – 등온 경로',
    path: '/basics/heat-work?process=isothermal&f=3&n=1&V1=10&T1=300&V2=25',
    capture: 'process-view',
  },
  {
    id: '06_path_isobaric_isochoric',
    title: '같은 시작·끝 상태 – 등압→등적 경로',
    path: '/basics/heat-work?process=isobaricIsochoric&f=3&n=1&V1=10&T1=300&V2=25',
    capture: 'process-view',
  },
  {
    id: '07_enthalpy_heat_split',
    title: '등압 가열: 공급한 열 = ΔU + PΔV',
    path: '/basics/enthalpy?f=3&n=1&dT=100',
    capture: 'heat-split',
  },
  {
    id: '08_gibbs_dG_T',
    title: 'ΔG–T 그래프와 T* (물이 끓음)',
    path: '/basics/gibbs?dH=40.7&dS=109&T=298',
    capture: 'gibbs-view',
  },

  // ── 열기관 ──
  {
    id: '09_carnot_ratio2',
    title: '카르노 사이클 (T_h = 600 K, T_c = 300 K, V₂/V₁ = 2)',
    path: '/cycles/carnot?f=3&n=1&Th=600&Tc=300&V1=5&ratio=2&p=0.5',
    capture: 'cycle-view',
  },
  {
    id: '10_carnot_ratio2_results',
    title: '카르노 사이클 결과 (V₂/V₁ = 2)',
    path: '/cycles/carnot?f=3&n=1&Th=600&Tc=300&V1=5&ratio=2&p=0.5',
    capture: 'results',
  },
  {
    id: '11_carnot_ratio4',
    title: '카르노 사이클 (같은 온도, V₂/V₁ = 4)',
    path: '/cycles/carnot?f=3&n=1&Th=600&Tc=300&V1=5&ratio=4&p=0.5',
    capture: 'cycle-view',
  },
  {
    id: '12_carnot_ratio4_results',
    title: '카르노 사이클 결과 (V₂/V₁ = 4)',
    path: '/cycles/carnot?f=3&n=1&Th=600&Tc=300&V1=5&ratio=4&p=0.5',
    capture: 'results',
  },

  // ── 통계열역학 ──
  {
    id: '13_two_solids_small',
    title: '두 아인슈타인 고체 – 작은 N (N_A = 30, N_B = 20, q = 60)',
    path: '/statistical/microstates?NA=30&NB=20&qTotal=60',
    capture: 'two-solids-prob',
  },
  {
    id: '14_two_solids_large',
    title: '두 아인슈타인 고체 – 큰 N (N_A = 600, N_B = 400, q = 1200)',
    path: '/statistical/microstates?NA=600&NB=400&qTotal=1200',
    capture: 'two-solids-prob',
  },
  {
    id: '15_exchange_start',
    title: '에너지 교환 – 시작 (교환 0회)',
    path: '/statistical/exchange?N=1000&a=3&seed=42&t=0',
    capture: 'histogram',
  },
  {
    id: '16_exchange_mid',
    title: '에너지 교환 – 중간 (입자당 3회)',
    path: '/statistical/exchange?N=1000&a=3&seed=42&t=3',
    capture: 'histogram',
  },
  {
    id: '17_exchange_converged',
    title: '에너지 교환 – 수렴 (입자당 300회)',
    path: '/statistical/exchange?N=1000&a=3&seed=42&t=300',
    capture: 'histogram',
  },
  {
    id: '18_exchange_ln_omega',
    title: '에너지 교환 – ln Ω 증가와 포화',
    path: '/statistical/exchange?N=1000&a=3&seed=42&t=300',
    capture: 'ln-omega',
  },
  {
    id: '19_boltzmann_low_T',
    title: '등간격 준위의 볼츠만 분포 – 저온 (T = 100 K)',
    path: '/statistical/boltzmann?preset=harmonic&eps=25&levels=6&T=100',
    capture: 'ladder-view',
  },
  {
    id: '20_boltzmann_high_T',
    title: '등간격 준위의 볼츠만 분포 – 고온 (T = 1500 K)',
    path: '/statistical/boltzmann?preset=harmonic&eps=25&levels=6&T=1500',
    capture: 'ladder-view',
  },
  {
    id: '21_rotor',
    title: '회전 준위 (g_J = 2J + 1): 점유 최대가 바닥 상태가 아님',
    path: '/statistical/boltzmann?preset=rotor&eps=5&levels=5&T=300',
    capture: 'ladder-view',
  },
  {
    id: '22_schottky',
    title: '2준위계 C_v의 쇼트키 봉우리',
    path: '/statistical/partition-function?preset=twoLevel&eps=20&T=97',
    capture: 'Cv-chart',
  },
  {
    id: '23_harmonic_U',
    title: '조화 진동자: 고온에서 U → k_BT',
    path: '/statistical/partition-function?preset=harmonic&eps=20&T=1000',
    capture: 'U-chart',
  },
  {
    id: '24_maxwell_he_co2',
    title: '맥스웰-볼츠만 속력 분포: He vs CO₂ (T = 300 K)',
    path: '/statistical/maxwell?gas=he&vs=co2&T=300&seed=1',
    capture: 'speed-distribution',
  },
  {
    id: '24b_maxwell_co2_values',
    title: 'CO₂ 특징 속력 (수치만)',
    path: '/statistical/maxwell?gas=co2&T=300&seed=1',
    valuesOnly: true,
  },
]

async function isUp(url: string) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}

/** 개발 서버가 없으면 띄우고, 뜰 때까지 기다린다 */
async function ensureServer(): Promise<ChildProcess | null> {
  if (await isUp(BASE)) return null
  const port = new URL(BASE).port || '5173'
  console.log(`개발 서버 시작 (포트 ${port})…`)
  const child = spawn('npx', ['vite', '--port', port, '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    if (await isUp(BASE)) return child
    await new Promise((r) => setTimeout(r, 500))
  }
  child.kill()
  throw new Error(`개발 서버가 ${BASE}에서 뜨지 않았습니다`)
}

/** 화면에 찍힌 수치를 읽는다: ValueReadout, data-value, 그래프 아래 설명, 에너지 막대 */
function readValues(page: Page, capture?: string) {
  return page.evaluate((cap) => {
    const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
    // 값과 단위가 서로 다른 요소에 있으므로 자식 노드 단위로 띄어 쓴다 (예: '0' + 'kJ' → '0 kJ')
    const spaced = (el: Element | null) =>
      el ? clean([...el.childNodes].map((n) => n.textContent ?? '').filter((t) => t.trim()).join(' ')) : ''
    const readouts: Record<string, string> = {}
    for (const el of document.querySelectorAll<HTMLElement>('[data-readout]')) {
      const label = clean(el.querySelector('[data-readout-label]')?.textContent)
      const value = spaced(el.querySelector('[data-readout-value]'))
      if (label) readouts[label] = value
    }
    const values: Record<string, string> = {}
    for (const el of document.querySelectorAll<HTMLElement>('[data-value]')) values[el.dataset.value!] = spaced(el)
    const root = cap ? document.querySelector(`[data-capture="${cap}"]`) : document.body
    const footers = [...(root?.querySelectorAll('[data-footer]') ?? [])].map((el) => clean(el.textContent))
    const energyBars = [...(root?.querySelectorAll<HTMLElement>('[data-energy-bars]') ?? [])].map((el) =>
      JSON.parse(el.dataset.energyBars!),
    )
    return { readouts, values, footers, energyBars }
  }, capture)
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  const server = await ensureServer()
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
    locale: 'ko-KR',
  })
  // 라이트 모드 고정 (앱은 localStorage의 theme을 먼저 본다)
  await context.addInitScript(() => localStorage.setItem('theme', 'light'))
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const results: Record<string, unknown> = {}
  try {
    for (const shot of SHOTS) {
      await page.goto(BASE + shot.path, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      const target = shot.capture ? page.locator(`[data-capture="${shot.capture}"]`).first() : null
      if (target) await target.waitFor({ state: 'visible' })
      else await page.locator('[data-capture="section"]').waitFor({ state: 'visible' })
      // 그래프 크기 계산·애니메이션이 끝날 때까지
      await page.waitForTimeout(1200)

      const file = shot.valuesOnly ? null : `images/${shot.id}.png`
      if (file) {
        const path = join(ROOT, 'portfolio', file)
        if (target) await target.screenshot({ path, animations: 'disabled' })
        else await page.screenshot({ path, fullPage: shot.fullPage ?? false, animations: 'disabled' })
      }
      results[shot.id] = {
        title: shot.title,
        file,
        path: shot.path,
        url: PUBLIC_BASE + shot.path,
        capture: shot.capture ?? (shot.fullPage ? 'full-page' : 'viewport'),
        ...(await readValues(page, shot.capture)),
      }
      console.log(`✓ ${shot.id}${file ? '' : ' (수치만)'}`)
    }
  } finally {
    await browser.close()
    server?.kill()
  }

  writeFileSync(
    VALUES_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        app: PUBLIC_BASE,
        viewport: '1600x900 @2x, light',
        pageErrors: errors,
        shots: results,
      },
      null,
      2,
    ) + '\n',
  )
  console.log(`\n${Object.keys(results).length}개 → ${VALUES_FILE}`)
  if (errors.length) {
    console.error('페이지 오류:', errors)
    process.exitCode = 1
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
