import { useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { attempts } from '@/features/sales/saleAttempt'
import { activateWaitingVersion, useWaitingVersion } from './serviceWorker'

/** "Hay una versión nueva": offered, never loaded by itself, and held while a sale is open (FR-086). */
export function UpdateNotice() {
  const waiting = useWaitingVersion()
  useLocation() // read again on each screen: a sale may have ended
  if (!waiting || attempts.anyOpen()) return null
  return (
    <output className="fixed right-4 bottom-4 left-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 shadow-lg sm:left-auto sm:max-w-sm print:hidden">
      <span>Hay una versión nueva de Virtue.</span>
      <Button onClick={activateWaitingVersion}>Recargar</Button>
    </output>
  )
}
