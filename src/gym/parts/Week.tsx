import { dayLabel } from '@/lib/format'
import type { GymOnPage, PageClass } from '../api'
import type { Reading } from '../useRead'
import { Block } from './Block'

export function Week({ title = 'Clases de esta semana', gym, reading, branchId = '' }: { title?: string; gym: Pick<GymOnPage, 'branches'>; reading: Reading<PageClass[]>; branchId?: string }) {
  const named = !branchId && gym.branches.length > 1
  return (
    <Block title={title} what="el horario" reading={reading}>
      {(all) => {
        const classes = all.filter((one) => !branchId || one.branchId === branchId)
        const days = [...new Set(classes.map((one) => one.localDate))]
        if (days.length === 0) return <p className="text-muted-ink">No hay clases publicadas para los próximos siete días.</p>
        return (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {days.map((day) => (
              <li key={day} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
                <h3 className="text-base first-letter:uppercase">{dayLabel(day)}</h3>
                <ul className="flex flex-col gap-2">
                  {classes
                    .filter((one) => one.localDate === day)
                    .map((one) => (
                      <li key={`${one.startTime}${one.endTime}${one.branchId}${one.activityName}`} className="grid grid-cols-[auto_1fr] gap-x-3">
                        <span className="figures text-muted-ink">
                          {one.startTime} a {one.endTime}
                        </span>
                        <span className="min-w-0 wrap-anywhere">
                          <span className="font-medium">{one.activityName}</span>
                          {named && <span className="block text-sm text-muted-ink">{gym.branches.find((branch) => branch.branchId === one.branchId)?.name}</span>}
                        </span>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )
      }}
    </Block>
  )
}
