import { cn } from '@/lib/utils'

const LEAF_LEFT = 'M16 28C9.5 23 5.5 15 6.5 5C12.5 8.5 16 16 16 28Z'
const LEAF_RIGHT = 'M16 28C22.5 23 26.5 15 25.5 5C19.5 8.5 16 16 16 28Z'

/** Leaf colours per ground: pine and progress green on light, mint on pine, white and mint inside a primary button. */
const TONES = {
  light: ['var(--pine)', 'var(--progress)'],
  pine: ['var(--mint)', 'var(--mint-light)'],
  button: ['#ffffff', 'var(--mint)'],
} as const

interface MarkProps {
  size?: number
  tone?: keyof typeof TONES
  /** The leaves open and close: the client's loader. */
  loading?: boolean
  className?: string
}

/** The Virtue mark: two leaves forming a V. Decorative; the text beside it names what is happening. */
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

/** Mark and the lower-case wordmark. Classes only: the site's HTML is written at build time, where the policy refuses `style`. */
export function Logo({ size = 28, tone = 'light' }: { size?: number; tone?: 'light' | 'pine' }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label="Virtue">
      <Mark size={size} tone={tone} />
      <span
        aria-hidden="true"
        className={cn('text-[1.4rem] leading-none font-bold tracking-[-0.04em]', tone === 'pine' ? 'text-white' : 'text-ink')}
      >
        virtue
      </span>
    </span>
  )
}
