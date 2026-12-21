import { dateTime } from '@/lib/format'

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

/** A moment in the operator's own timezone: the console belongs to no gym. */
export const When = ({ value }: { value: string }) => <time dateTime={value}>{dateTime(value, ZONE)}</time>
