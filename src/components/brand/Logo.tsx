import { cn } from '@/lib/utils'

export const LEAF_LEFT = 'M16 28C9.5 23 5.5 15 6.5 5C12.5 8.5 16 16 16 28Z'
export const LEAF_RIGHT = 'M16 28C22.5 23 26.5 15 25.5 5C19.5 8.5 16 16 16 28Z'

const TONES = {
  light: ['var(--pine)', 'var(--progress)'],
  pine: ['var(--mint)', 'var(--mint-light)'],
  button: ['#ffffff', 'var(--mint)'],
} as const

interface MarkProps {
  size?: number
  tone?: keyof typeof TONES
  loading?: boolean
  className?: string
}

export function Mark({ size = 24, tone = 'light', loading = false, className }: MarkProps) {
  const [left, right] = TONES[tone]
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('flex-none', loading && 'mark-loading', className)}
    >
      <path className="mark-leaf mark-leaf-left" d={LEAF_LEFT} fill={left} />
      <path className="mark-leaf mark-leaf-right" d={LEAF_RIGHT} fill={right} />
    </svg>
  )
}

export function Logo({ size = 28, tone = 'light' }: { size?: number; tone?: 'light' | 'pine' }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size} tone={tone} />
      <span
        className={cn('text-[1.4rem] leading-none font-bold tracking-[-0.04em]', tone === 'pine' ? 'text-white' : 'text-ink')}
      >
        virtue
      </span>
    </span>
  )
}
