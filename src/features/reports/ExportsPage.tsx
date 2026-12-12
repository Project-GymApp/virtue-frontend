import { useEffect, useState } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText } from '@/components/values'
import { Refusal } from '@/lib/problem'
import { useMorePages } from '@/lib/useMorePages'
import { exportFile, exportsList, type Export, type ReportKind } from './api'

// `/exportaciones` (US5-3): the gym's exports, newest first. While one is being made the list is read
// again every 3 s; a ready one downloads under the name the service gives it.

export const loader = async () => ({ page: await exportsList() })

const REPORT: Record<ReportKind, [string, string]> = {
  PAYMENTS: ['Pagos', 'pagos'],
  MEMBERSHIPS: ['Membresías', 'membresias'],
  CLIENTS: ['Clientes', 'clientes'],
  BRANCHES: ['Sedes', 'sedes'],
}

const STATE = {
  PENDING: ['Pendiente', 'neutral'],
  RUNNING: ['Generando', 'neutral'],
  READY: ['Lista', 'positive'],
  FAILED: ['Falló', 'refusal'],
  EXPIRED: ['Vencida', 'warning'],
} as const

const REFRESH_MS = 3_000

async function download(item: Export) {
  const { data, filename } = await exportFile(item.exportId)
  const url = URL.createObjectURL(data)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename ?? `${REPORT[item.report][1]}.${item.format.toLowerCase()}` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

function Download({ item, onExpired }: { item: Export; onExpired: (id: string) => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        download(item)
          .catch((error: unknown) => {
            if (error instanceof Refusal && error.status === 410) onExpired(item.exportId)
            else throw error
          })
          .finally(() => setBusy(false))
      }}
    >
      {busy ? <Loader label="Descargando" tone="light" /> : 'Descargar'}
    </Button>
  )
}

function columns(expired: Set<string>, onExpired: (id: string) => void): Column<Export>[] {
  return [
    { header: 'Reporte', cell: (e) => `${REPORT[e.report][0]} · ${e.format === 'XLSX' ? 'Excel' : 'PDF'}` },
    {
      header: 'Estado',
      cell: (e) => {
        const [label, tone] = STATE[expired.has(e.exportId) ? 'EXPIRED' : e.state]
        return (
          <span className="flex flex-col items-start gap-1">
            <StatusBadge tone={tone}>{label}</StatusBadge>
            {e.state === 'FAILED' && e.failure && <span className="text-sm text-muted-ink">{e.failure}</span>}
          </span>
        )
      },
    },
    { header: 'Pedida', cell: (e) => <DateText value={e.requestedAt} withTime /> },
    { header: 'Filas', cell: (e) => (e.rowCount ?? '—'), figures: true },
    {
      header: 'Archivo',
      action: true,
      cell: (e) =>
        e.state === 'READY' && !expired.has(e.exportId) ? (
          <Download item={e} onExpired={onExpired} />
        ) : e.state === 'EXPIRED' || e.state === 'FAILED' || expired.has(e.exportId) ? (
          <Link to={`/reportes/${REPORT[e.report][1]}`}>Exportar de nuevo</Link>
        ) : (
          'En preparación'
        ),
    },
  ]
}

export function Component() {
  const { page } = useLoaderData<typeof loader>()
  const revalidator = useRevalidator()
  const [expired, setExpired] = useState<Set<string>>(() => new Set())
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => exportsList(cursor))
  const working = page.items.some((e) => e.state === 'PENDING' || e.state === 'RUNNING')

  useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void revalidator.revalidate(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [working, revalidator])

  return (
    <>
      <PageHeader title="Exportaciones" description="Los archivos se preparan en segundo plano; esta lista se actualiza sola." />
      {rows.length === 0 ? (
        <EmptyState title="Aún no hay exportaciones" text="Desde un reporte, usa «Exportar» para llevarte los datos en Excel o PDF." action={<Link to="/reportes/pagos">Ir a reportes</Link>} />
      ) : (
        <DataList
          label="Exportaciones"
          rows={rows}
          columns={columns(expired, (id) => setExpired((current) => new Set(current).add(id)))}
          rowKey={(e) => e.exportId}
          onLoadMore={loadMore}
          loadingMore={loading}
        />
      )}
    </>
  )
}
