import type { Notice } from './api'
import { DateText } from './parts'

/** The renewal reminder (FR-016a): booked, but the membership ends before the class. */
export function RenewalNotice({ notice }: { notice: Notice }) {
  return (
    <p className="text-sm text-warning-ink">
      Tu membresía vence el <DateText value={notice.endDate} />, antes de esta clase. Si no renuevas, no podrás asistir.
    </p>
  )
}
