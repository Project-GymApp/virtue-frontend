import { dateTime } from '@/lib/format'

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

export const When = ({ value }: { value: string }) => <time dateTime={value}>{dateTime(value, ZONE)}</time>
