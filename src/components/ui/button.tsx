import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'

// Controls are 44 px high, the focus ring is the global one, press scales to 0.97 (DESIGN.md).
const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-base font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 ease-(--ease-out-quint) select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-5',
  {
    variants: {
      variant: {
        default: 'bg-pine text-white hover:bg-pine-hover',
        outline: 'border border-line-strong bg-surface text-ink hover:bg-table-head',
        ghost: 'text-ink hover:bg-table-head',
        destructive: 'bg-refusal-ink text-white hover:bg-[#7f1b14]',
        link: 'text-pine underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-control px-4',
        icon: 'size-control',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
