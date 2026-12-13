import { useState } from 'react'
import { currentShareUrl } from '../hooks/useQueryState'

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // http 주소 등 clipboard API를 못 쓰는 환경
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/** 지금 슬라이더·선택 상태가 담긴 주소를 복사한다. 이 주소로 열면 같은 화면이 재현된다. */
export function ShareLinkButton() {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [url, setUrl] = useState('')

  const onClick = async () => {
    const link = currentShareUrl()
    setUrl(link)
    const ok = await copyText(link)
    setStatus(ok ? 'copied' : 'failed')
    if (ok) setTimeout(() => setStatus('idle'), 2000)
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onClick}
        title="현재 상태를 재현하는 주소를 복사합니다"
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {status === 'copied' ? '✓ 복사됨' : '🔗 공유 링크'}
      </button>
      {status === 'failed' && (
        // 브라우저가 복사를 막으면 주소를 직접 복사할 수 있게 보여 준다
        <div className="absolute right-0 z-20 mt-1 w-80 rounded-md border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <p className="mb-1 text-xs text-slate-500">자동 복사가 막혔습니다. 아래 주소를 복사하세요.</p>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="공유 링크 주소"
            className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button type="button" onClick={() => setStatus('idle')} className="mt-1 text-xs text-slate-500 underline">
            닫기
          </button>
        </div>
      )}
    </div>
  )
}
