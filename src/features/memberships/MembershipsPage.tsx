import { Form, useLoaderData, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText } from '@/components/values'
import { withClientNames } from '@/features/clients/api'
import { membershipsEnding, type MembershipRow } from '@/features/sales/api'
import { addDays, dayStart, todayIn } from '@/lib/format'
import { useMorePages } from '@/lib/useMorePages'
import { loadGymContext, useShellData } from '@/shell/gymContext'

// `/membresias` (FR-034): active memberships ending in a period - this week by default - optionally
// those that let the client train at one branch. The renewal call list.

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const { timezone } = await loadGymContext()
  const today = todayIn(timezone)
  const from = url.searchParams.get('desde') || today
  const to = url.searchParams.get('hasta') || addDays(today, 7)
  const query = { endingFrom: dayStart(from, timezone), endingTo: dayStart(addDays(to, 1), timezone), branchId: url.searchParams.get('sede') || undefined }
  return { shown: { from, to }, query, page: await membershipsEnding(query).then(withClientNames) }
}

const COLUMNS: Column<MembershipRow & { clientName?: string }>[] = [
  { header: 'Cliente', cell: (m) => m.clientName ?? 'Cliente' },
  { header: 'Plan', cell: (m) => m.plan.name },
  { header: 'Vence', cell: (m) => <DateText value={m.endsAt} /> },
]

export function Component() {
  const { shown, query, page } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const [params] = useSearchParams()
  const submit = useSubmit()
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => membershipsEnding({ ...query, cursor }).then(withClientNames))
  const input = 'h-control rounded-md border border-line-strong bg-surface px-3 font-normal'

  return (
    <>
      <PageHeader title="Membresías" description="Las que vencen en el periodo: a quién llamar para renovar." />
      <Form
        className="flex flex-wrap items-end gap-3"
        onChange={(event) => {
          const filters = new FormData(event.currentTarget)
          for (const [name, value] of [...filters]) if (value === '') filters.delete(name)
          void submit(filters, { replace: true })
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Vencen desde
          <input type="date" name="desde" defaultValue={shown.from} max={shown.to} className={input} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Hasta
          <input type="date" name="hasta" defaultValue={shown.to} min={shown.from} className={input} />
        </label>
        {branches.length > 1 && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Entrenan en
            <select name="sede" defaultValue={params.get('sede') ?? ''} className={input}>
              <option value="">Todas las sedes</option>
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <noscript>
          <Button type="submit">Filtrar</Button>
        </noscript>
      </Form>
      {rows.length === 0 ? (
        <EmptyState title="Ninguna membresía vence en este periodo" text="Amplía las fechas o quita el filtro de sede." />
      ) : (
        <DataList label="Membresías que vencen" rows={rows} columns={COLUMNS} rowKey={(m) => m.membershipId} rowHref={(m) => `/membresias/${m.membershipId}`} onLoadMore={loadMore} loadingMore={loading} />
      )}
    </>
  )
}
