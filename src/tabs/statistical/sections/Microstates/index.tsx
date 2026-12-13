import { useMemo } from 'react'
import { FormulaBlock, Tex } from '../../../../components/FormulaBlock'
import { InternalLink } from '../../../../components/InternalLink'
import { ParameterSlider } from '../../../../components/ParameterSlider'
import { PlotPanel } from '../../../../components/PlotPanel'
import { ControlPanel, SectionShell } from '../../../../components/SectionShell'
import { ValueReadout } from '../../../../components/ValueReadout'
import { XYChart } from '../../../../components/XYChart'
import { useChartTheme } from '../../../../hooks/useChartTheme'
import { fmt } from '../../../../lib/format'
import { K_B } from '../../../../physics/constants'
import {
  distributionWidth,
  einsteinLnOmega,
  einsteinLnOmegaSlope,
  enumerateMicrostates,
  twoSolids,
} from '../../../../physics/statistical/combinatorics'
import { MicrostateGrid } from '../../shared/MicrostateGrid'
import { int, useQueryState } from '../../../../hooks/useQueryState'

const GRID_LIMIT = 300
const MAX_CHART_POINTS = 400
/** 온도 환산 예시용 양자 크기 [meV] */
const EPSILON_MEV = 10
const MEV = 1.602176634e-22

const SIZE_PRESETS = [
  { label: '작게', NA: 3, NB: 2, q: 6 },
  { label: '중간', NA: 30, NB: 20, q: 60 },
  { label: '크게', NA: 300, NB: 200, q: 600 },
  { label: '아주 크게', NA: 2000, NB: 1500, q: 4000 },
]

export default function Microstates() {
  const c = useChartTheme()
  const [N, setN] = useQueryState('N', 3, int(1, 8))
  const [q, setQ] = useQueryState('q', 4, int(0, 12))
  const [NA, setNA] = useQueryState('NA', 30, int(1, 2000))
  const [NB, setNB] = useQueryState('NB', 20, int(1, 2000))
  const [qTotal, setQTotal] = useQueryState('qTotal', 60, int(1, 4000))

  const states = useMemo(() => enumerateMicrostates(N, q, GRID_LIMIT), [N, q])
  const lnOmega = einsteinLnOmega(N, q)

  const two = useMemo(() => twoSolids(NA, NB, qTotal), [NA, NB, qTotal])
  const charts = useMemo(() => {
    const stride = Math.max(1, Math.ceil(two.points.length / MAX_CHART_POINTS))
    const pts = two.points.filter((_, i) => i % stride === 0 || i === two.points.length - 1)
    return {
      prob: [{ name: 'P(q_A)', data: pts.map((p) => ({ x: p.qA, y: p.probability * 100 })), color: c.accent, width: 2.5 }],
      ln: [
        { name: 'ln Ω_A', data: pts.map((p) => ({ x: p.qA, y: p.lnOmegaA })), color: c.heat },
        { name: 'ln Ω_B', data: pts.map((p) => ({ x: p.qA, y: p.lnOmegaB })), color: c.work },
        { name: 'ln(Ω_A·Ω_B)', data: pts.map((p) => ({ x: p.qA, y: p.lnOmega })), color: c.accent, width: 3 },
      ],
      slope: [
        { name: '∂lnΩ_A/∂q_A', data: pts.map((p) => ({ x: p.qA, y: einsteinLnOmegaSlope(NA, p.qA) })), color: c.heat },
        { name: '∂lnΩ_B/∂q_B', data: pts.map((p) => ({ x: p.qA, y: einsteinLnOmegaSlope(NB, qTotal - p.qA) })), color: c.work },
      ],
    }
  }, [two, NA, NB, qTotal, c])

  const peak = two.points[two.peakQA]
  const width = distributionWidth(two.points)
  const kTOverEps = 2 / (two.slopeA + two.slopeB)
  const T = (kTOverEps * EPSILON_MEV * MEV) / K_B

  return (
    <SectionShell
      title="미시상태와 거시상태"
      concept={
        <>
          <p>
            <strong>미시상태</strong>는 각 입자가 정확히 어떤 상태에 있는지를 모두 정한 것이고, <strong>거시상태</strong>는
            전체 에너지처럼 우리가 측정하는 양만 정한 것입니다. 하나의 거시상태에는 보통 엄청나게 많은 미시상태가 대응하며, 그
            개수가 <Tex tex="\Omega" />입니다.
          </p>
          <p>
            <strong>아인슈타인 고체</strong>는 원자를 N개의 독립된 진동자로 보고, 크기 ε인 에너지 양자 q개를 나눠 담는
            모형입니다. 고립계에서 모든 미시상태가 똑같이 일어날 수 있다고 가정하면(등확률 원리), 미시상태가 가장 많은 거시상태가
            가장 자주 관측되고, 그것이 바로 <strong>평형</strong>입니다.
          </p>
        </>
      }
      formulas={
        <>
          <FormulaBlock tex="\Omega(N, q) = \binom{q+N-1}{q} = \frac{(q+N-1)!}{q!\,(N-1)!}" caption="아인슈타인 고체의 경우의 수" highlight />
          <FormulaBlock tex="S = k_B \ln \Omega" caption="볼츠만 엔트로피" />
          <FormulaBlock tex="\frac{1}{T} = \frac{\partial S}{\partial U} = \frac{k_B}{\varepsilon}\frac{\partial \ln\Omega}{\partial q}" caption="온도의 통계적 정의" />
        </>
      }
      guide={[
        <>N = 3, q = 4에서 미시상태 15개를 직접 세어 보세요. 양자 4개가 한 진동자에 몰린 상태는 3개뿐입니다.</>,
        <>두 고체의 크기를 &ldquo;작게 → 아주 크게&rdquo;로 바꿔 보세요. 확률 분포가 점점 날카로운 봉우리가 되어, 사실상 한 거시상태만 관측됩니다.</>,
        <>
          기울기 그래프에서 두 곡선이 만나는 점이 확률 봉우리와 같은 위치입니다. 이 기울기가 같다는 것이 &ldquo;두 물체의 온도가 같다&rdquo;는
          뜻입니다.
        </>,
      ]}
    >
      <h2 className="text-lg font-semibold">① 미시상태 세어 보기</h2>
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ControlPanel>
          <ParameterSlider label={<>진동자 수 <Tex tex="N" /></>} min={1} max={8} step={1} value={N} onChange={setN} digits={0} />
          <ParameterSlider label={<>에너지 양자 수 <Tex tex="q" /></>} min={0} max={12} step={1} value={q} onChange={setQ} digits={0} />
          <FormulaBlock
            tex={`\\Omega(${N}, ${q}) = \\frac{${q + N - 1}!}{${q}!\\,${N - 1}!} = ${fmt(Math.exp(lnOmega), 0).replace(/,/g, '{,}')}`}
          />
          <ValueReadout label="S / k_B = ln Ω" value={fmt(lnOmega, 3)} />
        </ControlPanel>
        <PlotPanel
          capture="microstate-grid"
          title={states ? `가능한 모든 미시상태 (${states.length}개)` : '미시상태 목록'}
          footer="칸 하나가 진동자 하나, 점 하나가 에너지 양자 ε 하나입니다."
        >
          {states ? (
            <MicrostateGrid states={states} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">
              미시상태가 {fmt(Math.exp(lnOmega), 0)}개라 모두 그리기에는 너무 많습니다 ({GRID_LIMIT}개 이하에서 표시). N이나 q를 줄여 보세요.
            </p>
          )}
        </PlotPanel>
      </div>

      <h2 className="text-lg font-semibold">② 두 고체의 에너지 교환과 평형</h2>
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ControlPanel>
          <div className="flex flex-wrap gap-1.5">
            {SIZE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setNA(p.NA)
                  setNB(p.NB)
                  setQTotal(p.q)
                }}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {p.label}
              </button>
            ))}
          </div>
          <ParameterSlider label={<>고체 A의 진동자 수 <Tex tex="N_A" /></>} min={1} max={2000} step={1} value={NA} onChange={setNA} digits={0} />
          <ParameterSlider label={<>고체 B의 진동자 수 <Tex tex="N_B" /></>} min={1} max={2000} step={1} value={NB} onChange={setNB} digits={0} />
          <ParameterSlider label={<>전체 양자 수 <Tex tex="q_A + q_B" /></>} min={1} max={4000} step={1} value={qTotal} onChange={setQTotal} digits={0} />
          <div className="grid grid-cols-2 gap-2">
            <ValueReadout label="가장 확률 높은 q_A" value={String(two.peakQA)} sub={`q_B = ${qTotal - two.peakQA}`} />
            <ValueReadout label="봉우리 상대 폭 σ/q" value={fmt((width / qTotal) * 100, 2)} unit="%" />
          </div>
          <p className="text-xs text-slate-500">
            평형에서의 양자 분배 비율은 q_A/q_B ≈ N_A/N_B = {fmt(NA / NB, 2)}입니다.
          </p>
        </ControlPanel>
        <div className="space-y-4" data-capture="two-solids">
          <PlotPanel title="거시상태 q_A의 확률 P(q_A) = Ω_A·Ω_B / Ω_전체" height={240} capture="two-solids-prob">
            <XYChart
              series={charts.prob}
              xLabel="q_A"
              yLabel="P [%]"
              xDomain={[0, qTotal]}
              vLines={[{ x: two.peakQA, color: c.energy, label: '평형' }]}
              markers={[{ x: two.peakQA, y: peak.probability * 100, color: c.energy }]}
              yDigits={2}
            />
          </PlotPanel>
          <div className="grid gap-4 md:grid-cols-2">
            <PlotPanel title="ln Ω_A, ln Ω_B와 그 합" height={240}>
              <XYChart
                series={charts.ln}
                xLabel="q_A"
                yLabel="ln Ω"
                xDomain={[0, qTotal]}
                yDomain={[0, 'auto']}
                vLines={[{ x: two.peakQA, color: c.energy }]}
                legend
                yDigits={0}
              />
            </PlotPanel>
            <PlotPanel title="기울기 ∂ln Ω/∂q (= ε/k_BT)" height={240}>
              <XYChart
                series={charts.slope}
                xLabel="q_A"
                yLabel="∂ln Ω/∂q"
                xDomain={[0, qTotal]}
                yDomain={[0, Math.max(2 * Math.max(two.slopeA, two.slopeB), 0.5)]}
                vLines={[{ x: two.peakQA, color: c.energy }]}
                legend
                yDigits={2}
              />
            </PlotPanel>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-relaxed text-green-900 dark:border-green-900 dark:bg-green-950/30 dark:text-green-100">
          <p className="font-semibold">봉우리(평형)에서</p>
          <p data-value="봉우리 기울기" className="mt-1 tabular-nums">
            ∂ln Ω_A/∂q_A = {fmt(two.slopeA, 4)} &nbsp;≈&nbsp; ∂ln Ω_B/∂q_B = {fmt(two.slopeB, 4)}
          </p>
          <p className="mt-2">
            전체 ln(Ω_AΩ_B)가 최대이려면 q_A를 조금 옮겨도 변하지 않아야 하므로 두 기울기가 같아야 합니다. S = k_B ln Ω, U = qε를 쓰면
            이는 <Tex tex="\partial S_A/\partial U_A = \partial S_B/\partial U_B" />, 즉 두 고체의 <strong>1/T가 같다</strong>는 뜻입니다.
          </p>
        </div>
        <div className="space-y-2">
          <ValueReadout label="평형 온도 k_BT / ε = 1 / (∂ln Ω/∂q)" value={fmt(kTOverEps, 3)} />
          <ValueReadout
            label={`양자 크기 ε = ${EPSILON_MEV} meV라면`}
            value={fmt(T, 0)}
            unit="K"
            sub="T = ε / (k_B · ∂ln Ω/∂q)"
          />
        </div>
      </div>

      <InternalLink to="/basics/entropy">기본 개념 탭의 엔트로피 섹션에서 S = k_B ln Ω 다시 보기</InternalLink>
    </SectionShell>
  )
}
