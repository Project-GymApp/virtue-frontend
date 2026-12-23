import type { ReactNode } from 'react'
import { initials } from '@/lib/utils'
import type { GymOnPage } from '../api'
import { Contact } from './Contact'

export function Header({ gym, heading: Heading = 'h1', children }: { gym: GymOnPage; heading?: 'h1' | 'h3'; children?: ReactNode }) {
  return (
    <div className="on-pine bg-pine text-white">
      <div className="mx-auto flex max-w-[1120px] flex-col items-start gap-5 px-5 py-12 lg:py-16">
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-xl bg-mint text-xl font-bold text-pine-sunk">
          {initials(gym.name)}
        </span>
        <Heading className="text-[2.25rem] leading-[1.1] tracking-[-0.03em] text-balance wrap-anywhere sm:text-[2.75rem]">{gym.name}</Heading>
        {gym.description && <p className="max-w-prose text-lg whitespace-pre-line wrap-anywhere text-on-pine">{gym.description}</p>}
        <div className="flex flex-wrap gap-3 empty:hidden">
          {children}
          <Contact gym={gym} />
        </div>
      </div>
    </div>
  )
}
