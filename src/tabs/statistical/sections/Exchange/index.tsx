import { useRef, useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FormulaBlock, Tex } from '../../../../components/FormulaBlock'
import { ParameterSlider } from '../../../../components/ParameterSlider'
import { PlotPanel } from '../../../../components/PlotPanel'
import { ControlPanel, SectionShell } from '../../../../components/SectionShell'
import { SegmentedControl } from '../../../../components/SegmentedControl'
import { ValueReadout } from '../../../../components/ValueReadout'
import { XYChart } from '../../../../components/XYChart'
import { useAnimationFrame } from '../../../../hooks/useAnimationFrame'
import { tooltipStyle, useChartTheme } from '../../../../hooks/useChartTheme'
import { fmt } from '../../../../lib/format'
import { einsteinLnOmega } from '../../../../physics/statistical/combinatorics'
import {
  EnergyExchange,
  exchangeTemperature,
  geometricDistribution,
} from '../../../../physics/statistical/exchange'

/** 화면(히스토그램·그래프) 갱신 간격 [s] — 시뮬레이션은 매 프레임 돈다 */
const UI_INTERVAL = 0.1
const MAX_HISTORY = 600

const SPEEDS = [
  { value: 20, label: '느리게' },
  { value: 300, label: '보통' },
  { value: 3000, label: '빠르게' },
  { value: 30000, label: '매우 빠르게' },
]

interface Snapshot {
  counts: number[]
  steps: number
  lnOmega: number
}

/** 시작 상태: 모든 입자의 에너지가 같다 → 분포를 만드는 방법은 1가지 (ln Ω = 0) */
function initialSnapshot(N: number, e: number): Snapshot {
  const counts = new Array<number>(e + 1).fill(0)
  counts[e] = N
  return { counts, steps: 0, lnOmega: 0 }
}

export default function Exchange() {
  const c = useChartTheme()
  const [N, setN] = useState(500)
  const [initial, setInitial] = useState(3)
  const [speed, setSpeed] = useState(SPEEDS[1].value)
  const [playing, setPlaying] = useState(false)
  const [snap, setSnap] = useState<Snapshot>(() => initialSnapshot(500, 3))
  const [history, setHistory] = useState<{ x: number; y: number }[]>([{ x: 0, y: 0 }])
  const simRef = useRef<EnergyExchange | null>(null)
  const sinceUi = useRef(0)

  const takeSnapshot = (sim: EnergyExchange) => ({
    counts: [...sim.counts],
    steps: sim.steps,
    lnOmega: sim.lnOmegaOfDistribution(),
  })

  const reset = (n: number, e: number) => {
    const sim = new EnergyExchange(n, e)
    simRef.current = sim
    setSnap(takeSnapshot(sim))
    setHistory([{ x: 0, y: 0 }])
  }

  // N 또는 초기 에너지가 바뀌면 처음 상태로 되돌린다
  const changeSetup = (n: number, e: number) => {
    setN(n)
    setInitial(e)
    setPlaying(false)
    reset(n, e)
  }

  useAnimationFrame((dt) => {
    const sim = (simRef.current ??= new EnergyExchange(N, initial))
    sim.step(speed)
    sinceUi.current += dt
    if (sinceUi.current < UI_INTERVAL) return
    sinceUi.current = 0
    const s = takeSnapshot(sim)
    setSnap(s)
    setHistory((h) => {
      const next = [...h, { x: s.steps / sim.N, y: s.lnOmega }]
      // 너무 길어지면 하나 걸러 하나씩 남긴다
      return next.length > MAX_HISTORY ? next.filter((_, i) => i % 2 === 0 || i === next.length - 1) : next
    })
  }, playing)

  const mean = initial
  const tau = exchangeTemperature(mean)
  const lnOmegaAll = einsteinLnOmega(N, N * mean)
  const kMax = Math.max(Math.ceil(mean * 6), Math.min(snap.counts.length - 1, Math.ceil(mean * 10)), 4)
  const theory = geometricDistribution(mean, kMax)
  const hist = theory.map((p, k) => ({ k, sim: ((snap.counts[k] ?? 0) / N) * 100, theory: p * 100 }))

  return (
    <SectionShell
      title="에너지 교환 시뮬레이션"
      concept={
        <>
          <p>
            N개의 입자가 모두 같은 에너지(양자 {initial}개씩)를 가지고 시작합니다. 매 스텝 무작위로 두 입자를 골라, 첫 번째 입자가
            양자를 가지고 있으면 하나를 두 번째 입자에게 넘깁니다. 총에너지는 항상 보존됩니다.
          </p>
          <p>
            아무 규칙도 &ldquo;지수 분포를 만들라&rdquo;고 하지 않았는데도, 시간이 지나면 에너지 분포가 볼츠만 분포로 수렴합니다.
            그 분포를 만드는 미시상태의 수가 압도적으로 많기 때문입니다. 이것이 <strong>엔트로피 증가</strong>의 미시적 의미입니다.
          </p>
        </>
      }
      formulas={
        <>
          <FormulaBlock tex="p_k = \left(1-e^{-\varepsilon/k_BT}\right)e^{-k\varepsilon/k_BT}" caption="평형 분포 (이산 볼츠만 분포)" highlight />
          <FormulaBlock tex="\frac{k_BT}{\varepsilon} = \frac{1}{\ln(1 + 1/\bar{a})},\quad \bar a = \frac{q}{N}" caption="평균 에너지 ā로 정해지는 온도" />
          <FormulaBlock tex="\Omega_{\{n_k\}} = \frac{N!}{\prod_k n_k!}" caption="에너지 분포 {n_k}를 만드는 미시상태 수" />
        </>
      }
      guide={[
        <>재생을 누르고 히스토그램을 지켜보세요. 처음에는 한 막대(초기 에너지)만 있다가 점점 넓게 퍼져 빨간 이론 곡선에 맞춰집니다.</>,
        <>ln Ω 그래프는 처음에 0(모두 같은 에너지 → 배치 방법 1가지)에서 빠르게 올라가 점선 근처에서 포화합니다.</>,
        <>N을 100과 2000으로 바꿔 비교해 보세요. 입자가 많을수록 히스토그램의 요동이 작아져 이론 곡선과 더 잘 맞습니다.</>,
      ]}
    >
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ControlPanel>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
            >
              {playing ? '⏸ 일시정지' : '▶ 재생'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false)
                reset(N, initial)
              }}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
            >
              ↺ 리셋
            </button>
          </div>
          <div className="space-y-1">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">속도 (프레임당 교환 횟수)</span>
            <SegmentedControl ariaLabel="속도" value={speed} onChange={setSpeed} options={SPEEDS} />
          </div>
          <ParameterSlider label={<>입자 수 <Tex tex="N" /></>} min={100} max={2000} step={100} value={N} onChange={(v) => changeSetup(v, initial)} digits={0} />
          <ParameterSlider
            label={<>초기 에너지 (입자당 양자 수) <Tex tex="\bar a" /></>}
            unit="ε"
            min={1}
            max={10}
            step={1}
            value={initial}
            onChange={(v) => changeSetup(N, v)}
            digits={0}
          />
          <div className="grid grid-cols-2 gap-2">
            <ValueReadout label="입자당 교환 횟수" value={fmt(snap.steps / N, 1)} />
            <ValueReadout label="평형 온도 k_BT/ε" value={fmt(tau, 3)} />
          </div>
          <p className="text-xs text-slate-500">총에너지 = {N * initial}ε (항상 일정)</p>
        </ControlPanel>

        <PlotPanel title="에너지 히스토그램과 이론적 볼츠만 분포" height={320}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={hist} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="k"
                stroke={c.axis}
                tick={{ fill: c.axis, fontSize: 11 }}
                label={{ value: '입자의 에너지 [ε]', position: 'insideBottom', offset: -10, fill: c.axis, fontSize: 12 }}
              />
              <YAxis
                stroke={c.axis}
                tick={{ fill: c.axis, fontSize: 11 }}
                tickFormatter={(v: number) => `${fmt(v, 0)}%`}
                width={44}
                tickCount={6}
                domain={[0, (max: number) => Math.min(100, Math.ceil(max / 5) * 5)]}
              />
              <Tooltip {...tooltipStyle(c)} formatter={(v) => `${fmt(Number(v), 2)} %`} labelFormatter={(k) => `에너지 ${k}ε`} cursor={{ fill: c.grid, opacity: 0.4 }} />
              <Legend verticalAlign="top" height={26} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="sim" name="시뮬레이션" fill={c.series[0]} fillOpacity={0.75} isAnimationActive={false} />
              <Line dataKey="theory" name="볼츠만 분포 (같은 평균 에너지)" stroke={c.heat} strokeWidth={2.5} dot={{ r: 2.5 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </PlotPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <PlotPanel
          title="에너지 분포의 미시상태 수 ln Ω (= S / k_B)"
          height={260}
          footer="전체 양자 수가 고정이므로 계 전체의 Ω(N, q)는 변하지 않습니다. 증가하는 것은 '현재 에너지 분포 {n_k}'를 만드는 미시상태 수이고, 평형 분포가 전체 미시상태의 압도적 다수를 차지합니다."
        >
          <XYChart
            series={[{ name: 'ln Ω', data: history, color: c.energy, width: 2.5 }]}
            xLabel="입자당 교환 횟수"
            yLabel="ln Ω"
            xDomain={[0, Math.max(history[history.length - 1]?.x ?? 1, 1)]}
            yDomain={[0, Math.ceil(lnOmegaAll * 1.05)]}
            hLines={[{ y: lnOmegaAll, color: c.accent, label: '전체 ln Ω(N, q)' }]}
            xDigits={1}
            yDigits={0}
          />
        </PlotPanel>
        <div className="space-y-2">
          <ValueReadout label="현재 분포의 ln Ω" value={fmt(snap.lnOmega, 1)} tone="good" />
          <ValueReadout label="전체 미시상태 수 ln Ω(N, q)" value={fmt(lnOmegaAll, 1)} sub="모든 분포를 합친 값" />
          <ValueReadout label="현재 / 전체" value={fmt((snap.lnOmega / lnOmegaAll) * 100, 1)} unit="%" />
          <p className="text-xs leading-relaxed text-slate-500">
            평형에 이르면 분포 하나의 ln Ω가 전체 ln Ω(N, q)에 거의 육박합니다. 수많은 분포 가운데 평형 분포(와 그 근처)가 미시상태의
            대부분을 차지한다는 뜻입니다. N이 클수록 이 비율은 100%에 가까워집니다.
          </p>
        </div>
      </div>
    </SectionShell>
  )
}
