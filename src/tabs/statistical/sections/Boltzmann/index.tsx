import { useMemo } from 'react'
import { FormulaBlock, Tex } from '../../../../components/FormulaBlock'
import { ParameterSlider } from '../../../../components/ParameterSlider'
import { PlotPanel } from '../../../../components/PlotPanel'
import { ControlPanel, SectionShell } from '../../../../components/SectionShell'
import { SegmentedControl } from '../../../../components/SegmentedControl'
import { ValueReadout } from '../../../../components/ValueReadout'
import { XYChart } from '../../../../components/XYChart'
import { useChartTheme } from '../../../../hooks/useChartTheme'
import { fmt } from '../../../../lib/format'
import { boltzmannProbabilities, lnBoltzmannProbabilities, lnPartition } from '../../../../physics/statistical/boltzmann'
import { PRESET_INFO, presetLevels, withDegeneracy, type LevelPreset } from '../../../../physics/statistical/levels'
import { EnergyLadder } from '../../shared/EnergyLadder'
import { UNIT_LABEL, UNIT_OPTIONS, convertEnergy, tauFrom, type EnergyUnit } from '../../shared/energyUnits'
import { int, intList, num, oneOf, useQueryState } from '../../../../hooks/useQueryState'

type DegeneracyMode = 'preset' | 'one' | 'custom'

const PRESETS = Object.keys(PRESET_INFO) as LevelPreset[]
const DEFAULT_G: number[] = Array(15).fill(1)

export default function Boltzmann() {
  const c = useChartTheme()
  const [preset, setPreset] = useQueryState<LevelPreset>('preset', 'harmonic', oneOf(PRESETS))
  const [T, setT] = useQueryState('T', 300, num(1, 3000))
  const [eps, setEps] = useQueryState('eps', 25, num(1, 100)) // meV
  const [count, setCount] = useQueryState('levels', 6, int(2, 15))
  const [gMode, setGMode] = useQueryState<DegeneracyMode>('g', 'preset', oneOf(['preset', 'one', 'custom'] as const))
  const [customG, setCustomG] = useQueryState<number[]>('gList', DEFAULT_G, intList(1, 20, 15))
  const [unit, setUnit] = useQueryState<EnergyUnit>('unit', 'eps', oneOf(['eps', 'meV', 'kT'] as const))

  const tau = tauFrom(T, eps)
  const levels = useMemo(() => {
    const base = presetLevels(preset, count)
    if (gMode === 'one') return withDegeneracy(base, () => 1)
    if (gMode === 'custom') return withDegeneracy(base, (_, i) => customG[i] ?? 1)
    return base
  }, [preset, count, gMode, customG])

  const p = boltzmannProbabilities(levels, tau)
  const lnp = lnBoltzmannProbabilities(levels, tau)
  const lnZ = lnPartition(levels, tau)
  const peak = p.indexOf(Math.max(...p))
  const toUnit = (E: number) => convertEnergy(E, unit, eps, tau)
  const slope = -1 / convertEnergy(tau, unit, eps, tau) // d ln(p/g) / dE in 선택 단위

  const lnSeries = [
    {
      name: 'ln(p_i / g_i)',
      data: levels.map((l, i) => ({ x: toUnit(l.E), y: lnp[i] - Math.log(l.g) })),
      color: c.accent,
      width: 2,
    },
  ]

  return (
    <SectionShell
      title="볼츠만 분포"
      concept={
        <>
          <p>
            온도 T인 큰 열저장소와 에너지를 주고받는 작은 계(분자 하나)가 에너지 <Tex tex="E_i" />인 상태에 있을 확률은{' '}
            <Tex tex="e^{-E_i/k_BT}" />에 비례합니다. 계가 에너지를 가져가면 저장소의 미시상태 수가 그만큼 줄어들기 때문입니다.
          </p>
          <p>
            같은 에너지를 갖는 상태가 <Tex tex="g_i" />개(축퇴도)이면 그 준위의 확률은 <Tex tex="g_i" />배가 됩니다. 확률의 합이
            1이 되도록 나누는 값이 <strong>분배함수 Z</strong>입니다. 분포를 정하는 것은 에너지 자체가 아니라{' '}
            <strong>
              비율 <Tex tex="\varepsilon/k_BT" />
            </strong>
            입니다.
          </p>
        </>
      }
      formulas={
        <>
          <FormulaBlock tex="p_i = \frac{g_i\, e^{-E_i/k_BT}}{Z},\qquad Z = \sum_i g_i\, e^{-E_i/k_BT}" caption="볼츠만 분포" highlight />
          <FormulaBlock tex="\ln\frac{p_i}{g_i} = -\frac{E_i}{k_BT} - \ln Z" caption="E_i에 대해 기울기 −1/k_BT인 직선" />
          <FormulaBlock tex={`\\frac{k_BT}{\\varepsilon} = ${fmt(tau, 3)}`} caption="현재 비율" />
        </>
      }
      guide={[
        <>
          T → 0으로 내려 보세요. 거의 모든 입자가 바닥 상태로 내려갑니다 (<Tex tex="k_BT \ll \varepsilon" />).
        </>,
        <>T를 매우 크게 올려 보세요. 축퇴도가 모두 1이면 모든 준위의 확률이 같아지고, 축퇴가 있으면 g에 비례하게 됩니다.</>,
        <>
          T와 ε를 같은 비율로 바꿔 보세요(예: 300 K·25 meV → 600 K·50 meV). <Tex tex="\varepsilon/k_BT" />가 같으면 분포가
          똑같습니다.
        </>,
        <>&ldquo;회전 준위&rdquo;에서 T를 올리면 가장 많이 점유된 준위가 J = 0이 아닌 곳으로 옮겨 갑니다. 높은 준위일수록 g = 2J+1이 커지기 때문입니다.</>,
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
          <ParameterSlider label={<>온도 <Tex tex="T" /></>} unit="K" min={1} max={3000} step={1} value={T} onChange={setT} digits={0} />
          <ParameterSlider
            label={<>준위 간격 <Tex tex="\varepsilon" /></>}
            unit="meV"
            min={1}
            max={100}
            step={0.5}
            value={eps}
            onChange={setEps}
            digits={1}
          />
          <ParameterSlider
            label="준위 개수"
            min={2}
            max={15}
            step={1}
            value={preset === 'twoLevel' ? 2 : count}
            onChange={setCount}
            digits={0}
            disabled={preset === 'twoLevel'}
          />
          <div className="space-y-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">축퇴도 g_i</span>
            <SegmentedControl
              ariaLabel="축퇴도"
              value={gMode}
              onChange={setGMode}
              options={[
                { value: 'preset', label: '프리셋' },
                { value: 'one', label: '모두 1' },
                { value: 'custom', label: '직접' },
              ]}
            />
            {gMode === 'custom' && (
              <div className="grid grid-cols-5 gap-1">
                {levels.map((l, i) => (
                  <label key={l.label} className="text-center text-[10px] text-slate-500">
                    {l.label}
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={customG[i]}
                      onChange={(e) => {
                        const v = Math.min(Math.max(Math.round(Number(e.target.value) || 1), 1), 20)
                        setCustomG((g) => g.map((x, j) => (j === i ? v : x)))
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-1 py-0.5 text-center text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </ControlPanel>

        <div className="space-y-4" data-capture="ladder-view">
          <PlotPanel
            capture="ladder"
            title="에너지 준위 사다리"
            actions={<SegmentedControl ariaLabel="에너지 단위" value={unit} onChange={setUnit} options={UNIT_OPTIONS} />}
            footer="점 60개를 확률에 비례해 각 준위에 배치했습니다."
          >
            <EnergyLadder levels={levels} probabilities={p} energyLabel={(E) => `${fmt(toUnit(E), 2)} ${UNIT_LABEL[unit]}`} />
          </PlotPanel>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ValueReadout label="k_BT / ε" value={fmt(tau, 3)} />
            <ValueReadout label="k_BT" value={fmt(tau * eps, 2)} unit="meV" />
            <ValueReadout label="Z" value={fmt(Math.exp(lnZ), 3)} />
            <ValueReadout label="가장 많이 점유된 준위" value={levels[peak].label} />
          </div>
        </div>
      </div>

      <PlotPanel
        capture="ln-p-line"
        title="ln(p_i / g_i) – E_i : 기울기 −1/k_BT인 직선"
        height={280}
        footer={`기울기 = ${fmt(slope, 4)} / ${UNIT_LABEL[unit]} (= −1/k_BT). k_BT 단위로 보면 기울기는 항상 −1입니다.`}
      >
        <XYChart
          series={lnSeries}
          xLabel={`E [${UNIT_LABEL[unit]}]`}
          yLabel="ln(p/g)"
          xDomain={['dataMin', 'dataMax']}
          yDomain={['auto', 0]}
          markers={levels.map((l, i) => ({ x: toUnit(l.E), y: lnp[i] - Math.log(l.g), color: c.accent }))}
          xDigits={1}
          yDigits={1}
        />
      </PlotPanel>
    </SectionShell>
  )
}
