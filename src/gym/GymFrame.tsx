import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

export function GymFrame({ gym, children }: { gym?: { slug: string; name: string }; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-[4.5rem] max-w-[1120px] items-center justify-between gap-4 px-5 py-3">
          {gym && (
            <>
              <a href={`/gimnasio/${gym.slug}`} className="inline-flex min-h-control min-w-0 items-center font-semibold text-ink no-underline">
                <span className="truncate">{gym.name}</span>
              </a>
              <Button asChild variant="outline">
                <a href={`/g/${gym.slug}`} className="text-ink no-underline">
                  Entrar
                </a>
              </Button>
            </>
          )}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface">
        <p className="mx-auto max-w-[1120px] px-5 py-6 text-sm text-muted-ink">
          {gym ? `${gym.name} usa Virtue. ` : ''}
          <a href="/" className="inline-flex min-h-6 items-center">
            Qué es Virtue
          </a>
        </p>
      </footer>
    </div>
  )
}
