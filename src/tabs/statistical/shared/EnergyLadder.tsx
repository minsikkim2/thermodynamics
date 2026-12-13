import { useChartTheme } from '../../../hooks/useChartTheme'
import { useElementWidth } from '../../../hooks/useElementWidth'
import { fmt } from '../../../lib/format'

/** 확률 % 표기: 작은 값도 0%로 뭉개지지 않게 (0.017% 등) */
const pct = (x: number) => (x >= 0.1 ? fmt(x, 1) : fmt(x, 3))
import type { EnergyLevel } from '../../../physics/statistical/levels'

interface Props {
  levels: EnergyLevel[]
  probabilities: number[]
  /** 점으로 그릴 입자 수 */
  particles?: number
  /** 준위 에너지 표시용 (단위 변환된 값과 단위) */
  energyLabel: (E: number) => string
  height?: number
}

/** 확률에 비례해 정수 개로 나눈다 (최대 나머지 방식, 합이 정확히 total) */
function apportion(p: number[], total: number): number[] {
  const raw = p.map((x) => x * total)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left-- <= 0) break
    out[i]++
  }
  return out
}

const M = { top: 30, bottom: 14, left: 64, right: 12 }

/** 에너지 준위 사다리: 가로선 = 준위, 점 = 입자, 오른쪽 막대 = 점유 확률 */
export function EnergyLadder({ levels, probabilities, particles = 60, energyLabel, height = 340 }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const c = useChartTheme()
  const counts = apportion(probabilities, particles)
  const Emax = Math.max(...levels.map((l) => l.E), 1e-9)
  const Emin = Math.min(...levels.map((l) => l.E))
  const y = (E: number) => height - M.bottom - ((E - Emin) / (Emax - Emin || 1)) * (height - M.top - M.bottom)
  const barX = Math.max(width * 0.62, M.left + 140)
  const lineEnd = barX - 16
  const barMax = width - M.right - barX - 46
  const pMax = Math.max(...probabilities)
  const dotGap = 9

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label="에너지 준위 사다리">
        <text x={barX} y={12} fontSize={11} fill={c.axis}>
          점유 확률 p_i
        </text>
        {levels.map((l, i) => {
          const yy = y(l.E)
          const maxDots = Math.max(Math.floor((lineEnd - M.left - 8) / dotGap), 1)
          const n = Math.min(counts[i], maxDots)
          return (
            <g key={l.label}>
              <text x={M.left - 8} y={yy + 4} textAnchor="end" fontSize={11} fill={c.axis}>
                {energyLabel(l.E)}
              </text>
              <line x1={M.left} x2={lineEnd} y1={yy} y2={yy} stroke={c.text} strokeWidth={2} />
              <text x={M.left + 2} y={yy + 13} fontSize={10} fill={c.muted}>
                {l.label}
                {l.g > 1 ? ` · g=${l.g}` : ''}
              </text>
              {Array.from({ length: n }, (_, k) => (
                <circle key={k} cx={M.left + 8 + k * dotGap} cy={yy - 5} r={3.5} fill={c.accent} />
              ))}
              {counts[i] > n && (
                <text x={lineEnd - 2} y={yy - 9} textAnchor="end" fontSize={10} fill={c.accent}>
                  +{counts[i] - n}
                </text>
              )}
              <rect
                x={barX}
                y={yy - 5}
                width={Math.max((probabilities[i] / pMax) * barMax, 0.5)}
                height={10}
                rx={2}
                fill={c.series[0]}
                opacity={0.8}
              />
              <text
                x={barX + (probabilities[i] / pMax) * barMax + 4}
                y={yy + 4}
                fontSize={10}
                fill={c.text}
                data-value={`점유 확률 ${levels[i].label}`}
              >
                {pct(probabilities[i] * 100)}%
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
