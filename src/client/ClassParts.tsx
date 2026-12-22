import type { Notice } from './api'
import { DateText } from './parts'

export function RenewalNotice({ notice }: { notice: Notice }) {
  return (
    <p className="text-sm text-warning-ink">
      Tu membresía vence el <DateText value={notice.endDate} />, antes de esta clase. Si no renuevas, no podrás asistir.
    </p>
  )
}
