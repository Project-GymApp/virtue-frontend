import { useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader } from '@/components/page'
import { Tabs } from '@/components/Tabs'
import { DateText } from '@/components/values'
import { useMorePages } from '@/lib/useMorePages'
import { CatalogTabs } from '../CatalogTabs'
import { promotions, type Promotion, type PromotionState } from '../api'
import { Discount } from './Discount'

// `/catalogo/promociones` (FR-043): promotions by state, running ones first.

const STATES: Record<string, readonly [PromotionState, string, string]> = {
  vigentes: ['running', 'Vigentes', 'No hay promociones vigentes'],
  programadas: ['scheduled', 'Programadas', 'No hay promociones programadas'],
  terminadas: ['finished', 'Terminadas', 'Aún no ha terminado ninguna promoción'],
}

function stateOf(url: URL) {
  const slug = url.searchParams.get('estado') ?? 'vigentes'
  return slug in STATES ? slug : 'vigentes'
}

export async function loader({ request }: LoaderFunctionArgs) {
  const slug = stateOf(new URL(request.url))
  return { slug, page: await promotions(STATES[slug][0]) }
}

const COLUMNS: Column<Promotion>[] = [
  { header: 'Promoción', cell: (p) => p.name },
  { header: 'Código', cell: (p) => <code>{p.code}</code> },
  { header: 'Descuento', cell: (p) => <Discount promotion={p} />, figures: true },
  { header: 'Desde', cell: (p) => <DateText value={p.startsAt} withTime /> },
  { header: 'Hasta', cell: (p) => <DateText value={p.endedAt && p.endedAt < p.endsAt ? p.endedAt : p.endsAt} withTime /> },
]

export function Component() {
  const { slug, page } = useLoaderData<typeof loader>()
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => promotions(STATES[slug][0], cursor))
  return (
    <>
      <PageHeader title="Catálogo" actions={<Action to="/catalogo/promociones/nueva">Nueva promoción</Action>} />
      <CatalogTabs />
      <Tabs label="Estado de las promociones" tabs={Object.entries(STATES).map(([key, [, label]]) => ({ to: `?estado=${key}`, label, current: key === slug }))} />
      {rows.length === 0 ? (
        <EmptyState title={STATES[slug][2]} />
      ) : (
        <DataList
          key={slug}
          label={`Promociones ${STATES[slug][1].toLowerCase()}`}
          rows={rows}
          columns={COLUMNS}
          rowKey={(p) => p.promotionId}
          rowHref={(p) => `/catalogo/promociones/${p.promotionId}`}
          onLoadMore={loadMore}
          loadingMore={loading}
        />
      )}
    </>
  )
}
