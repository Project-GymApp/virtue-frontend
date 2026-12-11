import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface DialogProps {
  open: boolean
  title: string
  children: ReactNode
  /** Escape: omit to make the dialog answerable only by its buttons. */
  onDismiss?: () => void
  className?: string
}

/**
 * The browser's own modal `<dialog>`: focus held inside, Escape, the top layer. No library injects
 * styles, so the strict CSP holds (research R-804).
 */
export function Dialog({ open, title, children, onDismiss, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onDismiss?.()
      }}
      className={cn('m-auto w-[min(100vw-2rem,28rem)] rounded-xl border border-line bg-surface p-0 text-ink shadow-menu', className)}
    >
      {open && (
        <div className="flex flex-col gap-4 p-6">
          <h2 className="text-xl">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Asks once more before a destructive or irreversible action. */
export function ConfirmDialog({ open, title, children, confirmLabel, destructive, busy, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog open={open} title={title} onDismiss={busy ? undefined : onCancel}>
      <div className="text-muted-ink">{children}</div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  )
}
