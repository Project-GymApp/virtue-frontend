import type { ReactNode } from 'react'
import { WarningCircleIcon } from '@phosphor-icons/react'
import { Mark } from '@/components/brand/Logo'
import { cn } from '@/lib/utils'

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl">{title}</h1>
        {description && <p className="text-muted-ink">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

/** The mark's leaves opening and closing, beside the word for what is happening. */
export function Loader({ label, size = 20, tone = 'light' }: { label: string; size?: number; tone?: 'light' | 'button' }) {
  return (
    <output className="inline-flex items-center gap-2">
      <Mark size={size} tone={tone} loading />
      {label}
    </output>
  )
}

/** A list or table loading: rows with a slow shimmer, not a spinner. */
export function Skeleton({ rows = 5, label = 'Cargando' }: { rows?: number; label?: string }) {
  return (
    <output aria-label={label} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4">
          <span className="skeleton w-2/5" />
          <span className="skeleton w-1/5" />
          <span className="skeleton ml-auto w-1/6" />
        </div>
      ))}
    </output>
  )
}

function Sprouts() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" aria-hidden="true">
      <path d="M4 54h64" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
      <g className="sprout">
        <path d="M24 54V34" stroke="var(--pine)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M24 38c-8-1-12-7-12-14 7 0 12 5 12 14Z" fill="var(--pine)" />
        <path d="M24 34c7-1 11-6 11-12-6 0-11 4-11 12Z" fill="var(--progress)" />
      </g>
      <g className="sprout" style={{ animationDelay: '-2s' }}>
        <path d="M48 54V40" stroke="var(--pine)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M48 43c-6-1-9-5-9-10 5 0 9 4 9 10Z" fill="var(--progress)" />
        <path d="M48 40c5-1 8-4 8-9-5 0-8 3-8 9Z" fill="var(--pine)" />
      </g>
    </svg>
  )
}

/** Nothing here yet: a small drawing, one sentence, one action. */
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-8">
      <Sprouts />
      <h2 className="text-xl">{title}</h2>
      {text && <p className="max-w-prose text-muted-ink">{text}</p>}
      {action}
    </div>
  )
}

/** A part whose service did not answer: said plainly, never shown as a zero or an empty list (FR-083). */
export function Unavailable({ what, detail, className }: { what: string; detail?: string; className?: string }) {
  return (
    <output className={cn('flex gap-3 rounded-xl border border-line bg-warning p-4 text-warning-ink', className)}>
      <WarningCircleIcon aria-hidden="true" className="mt-0.5 size-5 flex-none" />
      <div>
        <p className="font-semibold">{what}: no disponible ahora</p>
        <p className="text-sm">{detail ?? 'El servicio no responde. No es un cero; intenta de nuevo en un momento.'}</p>
      </div>
    </output>
  )
}

/** A refusal beside the field it names. The control points at it with `aria-describedby`. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="flex items-center gap-1.5 text-sm text-refusal-ink">
      <WarningCircleIcon aria-hidden="true" className="size-4 flex-none" />
      {message}
    </p>
  )
}

const TONES = {
  positive: 'bg-tint text-tint-ink',
  warning: 'bg-warning text-warning-ink',
  refusal: 'bg-refusal text-refusal-ink',
  neutral: 'bg-table-head text-muted-ink border border-line',
} as const

/** A state as a word on a chip; colour is never the only signal. */
export function StatusBadge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-chip px-2.5 text-xs font-medium whitespace-nowrap', TONES[tone])}>
      {children}
    </span>
  )
}
