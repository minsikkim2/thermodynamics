interface Props {
  /** 각 미시상태: 진동자별 양자 수 */
  states: number[][]
}

/** 미시상태 목록. 한 카드 = 한 미시상태, 칸 = 진동자, 점 = 에너지 양자 */
export function MicrostateGrid({ states }: Props) {
  const maxQ = Math.max(1, ...states.map((s) => Math.max(...s)))
  const dotRows = Math.ceil(maxQ / 3)
  return (
    <div className="flex max-h-[26rem] flex-wrap gap-2 overflow-y-auto p-1">
      {states.map((s, i) => (
        <div
          key={s.join(',')}
          className="rounded-md border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-900/60"
          title={`미시상태 ${i + 1}: (${s.join(', ')})`}
        >
          <div className="flex gap-1">
            {s.map((q, j) => (
              <div
                key={j}
                className="grid w-7 grid-cols-3 content-end gap-0.5 rounded-sm border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950"
                style={{ height: 8 + dotRows * 7 }}
              >
                {Array.from({ length: q }, (_, k) => (
                  <span key={k} className="h-1.5 w-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400" />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-0.5 text-center text-[10px] tabular-nums text-slate-500">({s.join(',')})</div>
        </div>
      ))}
    </div>
  )
}
