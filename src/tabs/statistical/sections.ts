import { lazy } from 'react'
import type { SectionConfig } from '../../layout/SectionedTab'

/** "통계열역학" 탭의 섹션 목록 */
export const sections: SectionConfig[] = [
  { id: 'microstates', title: '미시상태와 거시상태', component: lazy(() => import('./sections/Microstates')) },
  { id: 'boltzmann', title: '볼츠만 분포', component: lazy(() => import('./sections/Boltzmann')) },
  { id: 'exchange', title: '에너지 교환 시뮬레이션', component: lazy(() => import('./sections/Exchange')) },
  { id: 'partition-function', title: '분배함수와 거시량', component: lazy(() => import('./sections/PartitionFunction')) },
  { id: 'maxwell', title: '맥스웰-볼츠만 속력 분포', component: lazy(() => import('./sections/Maxwell')) },
]
