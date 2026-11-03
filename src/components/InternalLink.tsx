import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** 다른 탭·섹션으로 이어지는 안내 링크 카드 */
export function InternalLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/70"
    >
      <span>{children}</span>
      <span aria-hidden>→</span>
    </Link>
  )
}
