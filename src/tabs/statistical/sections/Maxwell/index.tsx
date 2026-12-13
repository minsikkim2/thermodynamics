import { useMemo } from 'react'
import { FormulaBlock, Tex } from '../../../../components/FormulaBlock'
import { InternalLink } from '../../../../components/InternalLink'
import { ParameterSlider } from '../../../../components/ParameterSlider'
import { PlotPanel } from '../../../../components/PlotPanel'
import { ControlPanel, SectionShell } from '../../../../components/SectionShell'
import { SegmentedControl } from '../../../../components/SegmentedControl'
import { ValueReadout } from '../../../../components/ValueReadout'
import { XYChart, type XYSeries } from '../../../../components/XYChart'
import { useChartTheme } from '../../../../hooks/useChartTheme'
import { int, num, oneOf, useQueryState } from '../../../../hooks/useQueryState'
import { fmt } from '../../../../lib/format'
import { kelvinToCelsius } from '../../../../physics/constants'
import { mulberry32 } from '../../../../physics/statistical/exchange'
import { GASES, characteristicSpeeds, maxwellCurve, moleculeMass } from '../../../../physics/statistical/maxwell'
import { maxwellSpeedFactor } from '../../../../sim/random'

const BINS = 40
const GAS_IDS = GASES.map((g) => g.id)
/** 겹쳐 그릴 비교 기체: 없음 / 모든 기체 / 특정 기체 하나 */
const VS_OPTIONS = ['none', 'all', ...GAS_IDS]

export default function Maxwell() {
  const c = useChartTheme()
  const [gasId, setGasId] = useQueryState('gas', 'n2', oneOf(GAS_IDS))
  const [T, setT] = useQueryState('T', 300, num(50, 2000))
  const [samples, setSamples] = useQueryState('samples', 2000, int(100, 20000))
  const [seed, setSeed] = useQueryState('seed', 1, int(0, 1e9))
  const [vs, setVs] = useQueryState('vs', 'none', oneOf(VS_OPTIONS))

  const gas = GASES.find((g) => g.id === gasId) ?? GASES[0]
  const m = moleculeMass(gas.molarMass)
  const speeds = characteristicSpeeds(m, T)
  const vRms = speeds.rms
  const compared = GASES.filter((g) => g.id !== gasId && (vs === 'all' || vs === g.id))
  // 비교 기체가 더 가벼우면 그 분포까지 보이도록 가로축을 넓힌다
  const vMax = 3 * Math.max(vRms, ...compared.map((g) => characteristicSpeeds(moleculeMass(g.molarMass), T).rms))

  // 기본 개념 탭의 입자 애니메이션과 같은 방식으로 속력을 뽑는다: (맥스웰 상대 속력) × v_rms
  const histogram = useMemo(() => {
    const rand = mulberry32(seed)
    const width = vMax / BINS
    const counts = new Array<number>(BINS).fill(0)
    for (let i = 0; i < samples; i++) {
      const v = maxwellSpeedFactor(rand) * vRms
      const b = Math.floor(v / width)
      if (b < BINS) counts[b]++
    }
    // 세로축은 10⁻³ s/m 단위
    const density = counts.map((n) => (n / (samples * width)) * 1000)
    return [...density.map((y, i) => ({ x: i * width, y })), { x: vMax, y: density[BINS - 1] }]
  }, [seed, samples, vRms, vMax])

  const series: XYSeries[] = [
    { name: `입자 ${samples}개 히스토그램`, data: histogram, color: c.series[0], curve: 'stepAfter', width: 1.5 },
    {
      name: `이론 f(v) — ${gas.formula}`,
      data: maxwellCurve(m, T, vMax).map((p) => ({ x: p.v, y: p.f * 1000 })),
      color: c.heat,
      width: 3,
    },
  ]
  compared.forEach((g, i) => {
    series.push({
      name: `이론 f(v) — ${g.formula}`,
      data: maxwellCurve(moleculeMass(g.molarMass), T, vMax).map((p) => ({ x: p.v, y: p.f * 1000 })),
      color: compared.length === 1 ? c.alt : c.series[(i + 2) % c.series.length],
      dashed: true,
      width: compared.length === 1 ? 2.5 : 1.2,
    })
  })

  return (
    <SectionShell
      title="맥스웰-볼츠만 속력 분포"
      concept={
        <>
          <p>
            기체 분자의 속도 성분 하나하나는 볼츠만 분포 <Tex tex="e^{-mv_x^2/2k_BT}" />를 따릅니다. 속력 <Tex tex="v" />로 바꾸면
            같은 속력을 갖는 방향이 반지름 v인 구 껍질 전체(넓이 ∝ <Tex tex="v^2" />)이므로, 이 &ldquo;축퇴도&rdquo;가 곱해져 분포가 0에서
            시작해 봉우리를 갖게 됩니다.
          </p>
          <p>
            가벼운 분자일수록, 온도가 높을수록 빠르고 넓게 퍼집니다. 특징 속력 세 가지는 항상 최빈 &lt; 평균 &lt; rms 순서입니다.
          </p>
        </>
      }
      formulas={
        <>
          <FormulaBlock tex="f(v) = 4\pi\left(\frac{m}{2\pi k_BT}\right)^{3/2} v^2\, e^{-mv^2/2k_BT}" highlight />
          <FormulaBlock tex="v_p = \sqrt{\frac{2k_BT}{m}},\quad \bar v = \sqrt{\frac{8k_BT}{\pi m}},\quad v_{rms} = \sqrt{\frac{3k_BT}{m}}" caption="최빈 · 평균 · rms 속력" />
        </>
      }
      guide={[
        <>T를 4배로 올려 보세요. 특징 속력이 모두 2배(√4)가 되고 봉우리가 낮고 넓어집니다. 곡선 아래 넓이는 항상 1입니다.</>,
        <>기체를 He로 두고 &lsquo;비교&rsquo;에서 CO₂를 골라 보세요. 같은 온도(같은 평균 운동에너지)에서도 가벼운 He가 훨씬 빠릅니다.</>,
        <>입자 수를 100으로 줄이고 &ldquo;다시 뽑기&rdquo;를 눌러 보세요. 표본이 적으면 히스토그램이 이론 곡선 주위에서 크게 요동합니다.</>,
      ]}
    >
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ControlPanel>
          <SegmentedControl
            ariaLabel="기체 종류"
            value={gasId}
            onChange={setGasId}
            options={GASES.map((g) => ({ value: g.id, label: g.formula }))}
          />
          <p className="text-xs text-slate-500">
            {gas.name} · 분자량 {gas.molarMass} g/mol
          </p>
          <ParameterSlider
            label={<>온도 <Tex tex="T" /></>}
            unit="K"
            min={50}
            max={2000}
            step={10}
            value={T}
            onChange={setT}
            digits={0}
            secondary={`${fmt(kelvinToCelsius(T), 0)} °C`}
          />
          <ParameterSlider label="표본 입자 수" min={100} max={20000} step={100} value={samples} onChange={setSamples} digits={0} />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setSeed((s) => s + 1)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              🎲 다시 뽑기
            </button>
            <label className="flex items-center gap-1.5 text-sm">
              비교
              <select
                value={vs}
                onChange={(e) => setVs(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="none">없음</option>
                <option value="all">모든 기체</option>
                {GASES.filter((g) => g.id !== gasId).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.formula}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <ValueReadout label="최빈 속력 v_p" value={fmt(speeds.mostProbable, 0)} unit="m/s" />
            <ValueReadout label="평균 속력 v̄" value={fmt(speeds.mean, 0)} unit="m/s" />
            <ValueReadout label="rms 속력 v_rms" value={fmt(speeds.rms, 0)} unit="m/s" />
          </div>
        </ControlPanel>
        <PlotPanel
          capture="speed-distribution"
          className="self-start"
          title={`${gas.formula}의 속력 분포 (T = ${fmt(T, 0)} K)`}
          height={380}
          footer={
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <span style={{ color: c.energy }}>┆ 최빈 v_p</span>
              <span style={{ color: c.warn }}>┆ 평균 v̄</span>
              <span style={{ color: c.accent }}>┆ rms v_rms</span>
            </span>
          }
        >
          <XYChart
            series={series}
            xLabel="v [m/s]"
            yLabel="f(v) [10⁻³ s/m]"
            xDomain={[0, vMax]}
            vLines={[
              { x: speeds.mostProbable, color: c.energy },
              { x: speeds.mean, color: c.warn },
              { x: speeds.rms, color: c.accent },
            ]}
            legend
            yDigits={2}
          />
        </PlotPanel>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <p>
          <strong>이상기체 입자 애니메이션과의 연결</strong> — 기본 개념 탭의 피스톤 애니메이션은 각 입자의 속력을 이 섹션의 히스토그램과
          똑같은 방법(맥스웰 상대 속력 × √T 비례 배율)으로 정합니다. 그래서 그 입자들의 속력 히스토그램이 위의 이론 곡선을 따릅니다.
        </p>
        <p className="text-xs text-slate-500">
          단, 그 애니메이션은 입자끼리 충돌하지 않는 이상기체라서 분포가 &ldquo;생겨나는&rdquo; 과정이 아니라 처음부터 이 분포를 따르도록
          만든 것입니다. 무작위 교환만으로 볼츠만 분포가 생겨나는 과정은 &ldquo;에너지 교환 시뮬레이션&rdquo; 섹션에서 볼 수 있습니다.
        </p>
        <div className="grid gap-2 md:grid-cols-2">
          <InternalLink to="/basics/ideal-gas">기본 개념 탭의 이상기체 입자 애니메이션 보기</InternalLink>
          <InternalLink to="/statistical/exchange">에너지 교환 시뮬레이션으로 가기</InternalLink>
        </div>
      </div>
    </SectionShell>
  )
}
