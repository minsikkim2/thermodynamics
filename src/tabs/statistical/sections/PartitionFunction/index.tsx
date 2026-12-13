import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FormulaBlock, Tex } from '../../../../components/FormulaBlock'
import { InternalLink } from '../../../../components/InternalLink'
import { ParameterSlider } from '../../../../components/ParameterSlider'
import { PlotPanel } from '../../../../components/PlotPanel'
import { ControlPanel, SectionShell } from '../../../../components/SectionShell'
import { SegmentedControl } from '../../../../components/SegmentedControl'
import { ValueReadout } from '../../../../components/ValueReadout'
import { XYChart, type XYSeries } from '../../../../components/XYChart'
import { tooltipStyle, useChartTheme } from '../../../../hooks/useChartTheme'
import { fmt } from '../../../../lib/format'
import { linspace } from '../../../../physics/constants'
import { partitionTerms } from '../../../../physics/statistical/boltzmann'
import { PRESET_INFO, presetLevels, type LevelPreset } from '../../../../physics/statistical/levels'
import { thermoCurve, thermoQuantities } from '../../../../physics/statistical/thermo'
import { tauFrom } from '../../shared/energyUnits'
import { num, oneOf, useQueryState } from '../../../../hooks/useQueryState'

const T_MIN = 2
const T_MAX = 2000
const CURVE_POINTS = 140
const BAR_LEVELS = 15
/** 쇼트키 봉우리 위치 k_BT/ε (2준위계) */
const SCHOTTKY_TAU = 0.4168

/** 가장 높은 온도에서도 무시할 수 있을 만큼(e^−40) 준위를 넉넉히 만든다 */
function levelsFor(preset: LevelPreset, tauMax: number) {
  const Ecut = 40 * tauMax + 10
  if (preset === 'harmonic') return presetLevels('harmonic', Math.ceil(Ecut))
  if (preset === 'rotor') return presetLevels('rotor', Math.ceil(Math.sqrt(Ecut)) + 2)
  return presetLevels('twoLevel', 2)
}

export default function PartitionFunction() {
  const c = useChartTheme()
  const [preset, setPreset] = useQueryState<LevelPreset>('preset', 'twoLevel', oneOf(Object.keys(PRESET_INFO) as LevelPreset[]))
  const [eps, setEps] = useQueryState('eps', 20, num(5, 100)) // meV
  const [T, setT] = useQueryState('T', 100, num(T_MIN, T_MAX))

  const tauMax = tauFrom(T_MAX, eps)
  const levels = useMemo(() => levelsFor(preset, tauMax), [preset, tauMax])
  const tau = tauFrom(T, eps)
  const now = thermoQuantities(levels, tau)

  const curves = useMemo(() => {
    const Ts = linspace(T_MIN, T_MAX, CURVE_POINTS)
    const q = thermoCurve(
      levels,
      Ts.map((t) => tauFrom(t, eps)),
    )
    const line = (name: string, key: 'U' | 'Cv' | 'S' | 'F', color: string): XYSeries => ({
      name,
      data: q.map((v, i) => ({ x: Ts[i], y: v[key] })),
      color,
      width: 2.5,
    })
    return {
      U: line('U', 'U', c.energy),
      Cv: line('C_v', 'Cv', c.heat),
      S: line('S', 'S', c.accent),
      F: line('F', 'F', c.work),
      Ts,
    }
  }, [levels, eps, c])

  const terms = partitionTerms(levels.slice(0, BAR_LEVELS), tau)
  const Z = Math.exp(now.lnZ)
  const bars = terms.map((t, i) => ({ name: levels[i].label, term: t }))

  // 고온 극한(에너지 등분배) 기준선
  const classical = (slope: number): XYSeries => ({
    name: '고전 극한',
    data: curves.Ts.map((t) => ({ x: t, y: slope * tauFrom(t, eps) })),
    color: c.muted,
    dashed: true,
    width: 1.5,
  })
  const flat = (y: number): XYSeries => ({
    name: '고전 극한',
    data: [
      { x: T_MIN, y },
      { x: T_MAX, y },
    ],
    color: c.muted,
    dashed: true,
    width: 1.5,
  })
  const uSeries = preset === 'twoLevel' ? [curves.U] : [curves.U, classical(1)]
  const cSeries = preset === 'twoLevel' ? [curves.Cv] : [curves.Cv, flat(1)]
  const schottkyT = SCHOTTKY_TAU / tauFrom(1, eps) // τ ∝ T 이므로 T = τ* / τ(1 K)
  const vLine = [{ x: T, color: c.text }]

  return (
    <SectionShell
      title="분배함수와 거시량"
      concept={
        <>
          <p>
            <strong>분배함수</strong> <Tex tex="Z" />는 각 상태의 볼츠만 인자를 모두 더한 값으로, 그 온도에서{' '}
            <strong>유효하게 접근 가능한 상태의 수</strong>를 뜻합니다. 낮은 온도에서는 바닥 상태만 접근 가능해 Z ≈ 1이고, 온도가
            오를수록 더 많은 상태가 기여해 Z가 커집니다.
          </p>
          <p>
            Z 하나만 알면 모든 열역학 양을 미분으로 구할 수 있습니다. 미시 세계(에너지 준위)와 거시 세계(U, C_v, S, F)를 잇는
            다리입니다. 아래 그래프는 모두 <strong>입자 하나당</strong> 값이며, 1몰이면 k_B 대신 R을 곱합니다.
          </p>
        </>
      }
      formulas={
        <>
          <FormulaBlock tex="Z = \sum_i g_i\, e^{-\beta E_i},\qquad \beta = \frac{1}{k_BT}" highlight />
          <FormulaBlock tex="U = -\frac{\partial \ln Z}{\partial \beta},\qquad C_v = \frac{\partial U}{\partial T}" />
          <FormulaBlock tex="S = k_B\ln Z + \frac{U}{T},\qquad F = -k_BT\ln Z = U - TS" />
        </>
      }
      guide={[
        <>2준위계에서 T를 움직이며 C_v 그래프를 보세요. k_BT ≈ 0.42ε 근처에서 봉우리(쇼트키 비정상)가 나타납니다. 그보다 차가우면 들뜰 수 없고, 뜨거우면 이미 반반이라 더 흡수할 수 없습니다.</>,
        <>조화 진동자에서 T를 올리면 U가 점선 U = k_BT에 붙고 C_v → k_B가 됩니다. 이것이 에너지 등분배입니다.</>,
        <>Z 막대에서 T를 올리면 기여하는 항(유효 상태 수)이 늘어나는 것을 확인해 보세요. 2준위계의 Z는 최대 2를 넘지 못합니다.</>,
      ]}
    >
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ControlPanel>
          <SegmentedControl
            ariaLabel="에너지 구조"
            value={preset}
            onChange={setPreset}
            options={(Object.keys(PRESET_INFO) as LevelPreset[]).map((k) => ({ value: k, label: PRESET_INFO[k].name }))}
          />
          <p className="text-xs text-slate-500">{PRESET_INFO[preset].description}</p>
          <ParameterSlider label={<>온도 <Tex tex="T" /></>} unit="K" min={T_MIN} max={T_MAX} step={1} value={T} onChange={setT} digits={0} />
          <ParameterSlider label={<>준위 간격 <Tex tex="\varepsilon" /></>} unit="meV" min={5} max={100} step={1} value={eps} onChange={setEps} digits={0} />
          <div className="grid grid-cols-2 gap-2">
            <ValueReadout label="k_BT / ε" value={fmt(tau, 3)} />
            <ValueReadout label="Z (유효 상태 수)" value={fmt(Z, 3)} />
            <ValueReadout label="U / ε" value={fmt(now.U, 3)} tone="energy" />
            <ValueReadout label="C_v / k_B" value={fmt(now.Cv, 3)} tone="heat" />
            <ValueReadout label="S / k_B" value={fmt(now.S, 3)} />
            <ValueReadout label="F / ε" value={fmt(now.F, 3)} tone="work" />
          </div>
        </ControlPanel>
        <PlotPanel
          capture="Z-terms"
          title={`Z의 각 항 g_i e^(−E_i/k_BT) — 합계 Z = ${fmt(Z, 3)}`}
          height={300}
          footer={levels.length > BAR_LEVELS ? `처음 ${BAR_LEVELS}개 준위만 표시합니다.` : undefined}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bars} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke={c.axis} tick={{ fill: c.axis, fontSize: 10 }} interval={0} />
              <YAxis stroke={c.axis} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={(v: number) => fmt(v, 2)} width={48} />
              <Tooltip {...tooltipStyle(c)} formatter={(v) => fmt(Number(v), 4)} cursor={{ fill: c.grid, opacity: 0.4 }} />
              <Bar dataKey="term" name="기여" isAnimationActive={false}>
                {bars.map((b, i) => (
                  <Cell key={b.name} fill={c.series[i === 0 ? 0 : 4]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </PlotPanel>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <PlotPanel capture="U-chart" title="내부에너지 U / ε" height={240} footer={preset !== 'twoLevel' ? '점선: 고전 극한 U = k_BT' : 'U는 최대 ε/2에 수렴 (두 준위가 반반)'}>
          <XYChart series={uSeries} xLabel="T [K]" yLabel="U / ε" xDomain={[0, T_MAX]} yDomain={[0, 'auto']} vLines={vLine} markers={[{ x: T, y: now.U, color: c.energy }]} yDigits={2} />
        </PlotPanel>
        <PlotPanel
          capture="Cv-chart"
          title="열용량 C_v / k_B"
          height={240}
          footer={preset === 'twoLevel' ? `쇼트키 봉우리: k_BT ≈ ${SCHOTTKY_TAU.toFixed(3)}ε → T ≈ ${fmt(schottkyT, 0)} K` : '점선: 고전 극한 C_v = k_B'}
        >
          <XYChart
            series={cSeries}
            xLabel="T [K]"
            yLabel="C_v / k_B"
            xDomain={[0, T_MAX]}
            yDomain={[0, preset === 'twoLevel' ? 0.5 : 1.2]}
            vLines={preset === 'twoLevel' ? [...vLine, { x: schottkyT, color: c.heat, label: '쇼트키' }] : vLine}
            markers={[{ x: T, y: now.Cv, color: c.heat }]}
            yDigits={2}
          />
        </PlotPanel>
        <PlotPanel capture="S-chart" title="엔트로피 S / k_B" height={240} footer={preset === 'twoLevel' ? 'S는 최대 ln 2 ≈ 0.693 (두 상태가 같은 확률)' : 'T → 0에서 S → 0 (제3법칙)'}>
          <XYChart
            series={preset === 'twoLevel' ? [curves.S, flat(Math.LN2)] : [curves.S]}
            xLabel="T [K]"
            yLabel="S / k_B"
            xDomain={[0, T_MAX]}
            yDomain={[0, 'auto']}
            vLines={vLine}
            markers={[{ x: T, y: now.S, color: c.accent }]}
            yDigits={2}
          />
        </PlotPanel>
        <PlotPanel capture="F-chart" title="헬름홀츠 자유에너지 F / ε" height={240} footer="F = U − TS: 온도가 오르면 엔트로피 항이 커져 F가 감소">
          <XYChart series={[curves.F]} xLabel="T [K]" yLabel="F / ε" xDomain={[0, T_MAX]} yDomain={['auto', 'auto']} vLines={vLine} markers={[{ x: T, y: now.F, color: c.work }]} yDigits={2} />
        </PlotPanel>
      </div>

      {preset === 'harmonic' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <p>
            <strong>에너지 등분배와의 연결</strong> — 진동 모드 하나는 운동에너지와 위치에너지 두 개의 제곱항을 가지므로, 고온에서
            각각 <Tex tex="\tfrac12 k_BT" />씩 받아 <Tex tex="U \to k_BT" />가 됩니다. 기본 개념 탭의 <Tex tex="U = \tfrac{f}{2}nRT" />는
            이 고전 극한을 자유도마다 적용한 결과입니다. 낮은 온도에서 U가 점선보다 작은 것은 양자화된 준위를 들뜨게 할 만큼
            에너지가 부족하기 때문이며, 이 때문에 이원자 기체의 진동 자유도는 상온에서 &ldquo;얼어&rdquo; 있습니다.
          </p>
          <InternalLink to="/basics/internal-energy">기본 개념 탭의 내부에너지 섹션(U = (f/2)nRT) 보기</InternalLink>
        </div>
      )}
      {preset === 'rotor' && (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          선형 분자의 회전은 자유도가 2개이므로 고온에서 <Tex tex="U \to 2 \times \tfrac12 k_BT = k_BT" />, <Tex tex="C_v \to k_B" />가 됩니다.
          이원자 기체의 f = 5 중 2가 바로 이 회전 자유도입니다.
        </p>
      )}
    </SectionShell>
  )
}
