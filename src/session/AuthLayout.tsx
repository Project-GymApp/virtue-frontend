import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo, Mark } from '@/components/brand/Logo'

// The screens before a session: the form on the ground, a pine panel of swaying sprouts beside it
// from 900 px (research R-811). The panel is decoration only.

/** Pseudo-random but fixed: the same field on every visit. */
const SPROUTS = Array.from({ length: 22 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1
  return { left: 4 + r(1) * 92, top: 8 + (i / 22) * 84 + r(2) * 6, size: [30, 38, 46, 56, 64][Math.floor(r(3) * 5)], delay: -r(4) * 5.2 }
})

function SproutField() {
  return (
    <aside aria-hidden="true" className="relative m-3 hidden flex-[0_1_46%] overflow-hidden rounded-[20px] bg-pine min-[900px]:block">
      {SPROUTS.map((sprout, i) => (
        <span
          key={i}
          className="sprout absolute"
          style={{ left: `${sprout.left}%`, top: `${sprout.top}%`, margin: `-${sprout.size}px 0 0 -${sprout.size / 2}px`, animationDelay: `${sprout.delay}s` }}
        >
          <Mark size={sprout.size} tone="pine" />
        </span>
      ))}
    </aside>
  )
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <div className="flex min-w-0 flex-[1_1_560px] flex-col px-6 py-7 md:px-10">
        <header>
          <Link to="/" aria-label="Virtue, inicio" className="inline-flex no-underline">
            <Logo size={26} />
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="flex w-full max-w-[380px] flex-col gap-7">{children}</div>
        </main>
      </div>
      <SproutField />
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

/** The one confirmation of a recovery request, whether or not the email belongs to anyone (FR-003). */
export function RecoverySent({ email, slug }: { email: string; slug: string }) {
  return (
    <>
      <AuthHeading title="Revisa tu correo">
        Si {email} entra a <strong className="font-semibold text-ink">{slug}</strong>, en unos minutos le llega el enlace. Sirve
        una sola vez.
      </AuthHeading>
      <p className="text-sm text-muted-ink">
        ¿No llega? Mira en correo no deseado o pide otro en unos minutos. Si sigue sin llegar, quien administra el gimnasio puede enviarte
        el acceso de nuevo.
      </p>
      <Link to={`/g/${slug}`}>Volver a entrar</Link>
    </>
  )
}
