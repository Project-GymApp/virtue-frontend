import type { ReactNode } from 'react'
import { LEAF_LEFT, LEAF_RIGHT, Logo } from '@/components/brand/Logo'

// The screens before a session: the form on the ground, a pine panel beside it from 900 px. The panel is
// decoration only: the Virtue mark once, larger than the panel and cut by its edges.

function BrandPanel() {
  return (
    <aside aria-hidden="true" className="relative m-3 hidden flex-[0_1_46%] overflow-hidden rounded-[20px] bg-pine min-[900px]:block">
      <svg viewBox="8 9 16 17" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <path d={LEAF_LEFT} fill="var(--pine-raised)" />
        <path d={LEAF_RIGHT} fill="var(--progress)" />
      </svg>
    </aside>
  )
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <div className="flex min-w-0 flex-[1_1_560px] flex-col px-6 py-7 md:px-10">
        <header>
          <a href="/" aria-label="Virtue, inicio" className="inline-flex no-underline">
            <Logo size={26} />
          </a>
        </header>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="flex w-full max-w-[380px] flex-col gap-7">{children}</div>
        </main>
      </div>
      <BrandPanel />
    </div>
  )
}

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-[1.875rem] leading-tight tracking-[-0.025em]">{title}</h1>
      {children && <p className="text-muted-ink">{children}</p>}
    </div>
  )
}
