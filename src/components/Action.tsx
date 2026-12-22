import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { screenFor } from '@/routes'
import { useCan } from '@/session/can'
import type { Needs } from '@/session/can'

type ButtonProps = ComponentProps<typeof Button>

interface ActionProps extends Omit<ButtonProps, 'asChild'> {
  to?: string
  needs?: Needs
  children: ReactNode
}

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
