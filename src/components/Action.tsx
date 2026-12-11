import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { screenFor } from '@/routes'
import { useCan } from '@/session/can'
import type { Needs } from '@/session/can'

type ButtonProps = ComponentProps<typeof Button>

interface ActionProps extends Omit<ButtonProps, 'asChild'> {
  /** A screen to open: its permission comes from the route table. */
  to?: string
  /** What a button's operation needs; a link may add to its screen's. */
  needs?: Needs
  children: ReactNode
}

/**
 * Every mutating action and every link to a screen behind a permission (US4, research R-803): shown
 * only when the session may use it, so nobody is offered what would be refused.
 */
export function Action({ to, needs, children, ...button }: ActionProps) {
  const can = useCan()
  if (!can(needs) || (to !== undefined && !can(screenFor(to)?.needs))) return null
  if (to === undefined) return <Button {...button}>{children}</Button>
  return (
    <Button asChild {...button}>
      <Link to={to}>{children}</Link>
    </Button>
  )
}
