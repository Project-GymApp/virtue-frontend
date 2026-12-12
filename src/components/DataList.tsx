import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CaretRightIcon } from '@phosphor-icons/react'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  /** Money and counts: tabular figures, right-aligned. */
  figures?: boolean
  /** Buttons for the row: on a card they are always shown, below its lines. */
  action?: boolean
}

interface DataListProps<T> {
  label: string
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  rowHref?: (row: T) => string
  /** Shown when the service gave a next cursor; the screen decides how the next page is fetched. */
  onLoadMore?: () => void
  loadingMore?: boolean
}

/**
 * A table from 768 px, a list of cards below it: the first column is the card's title, the next three
 * its lines, and the whole card links to the row. "Cargar más" asks for the next page; nothing loads a
 * whole collection (FR-083).
 */
export function DataList<T>({ label, rows, columns, rowKey, rowHref, onLoadMore, loadingMore }: DataListProps<T>) {
  const [title, ...rest] = columns
  const details = rest.filter((column) => !column.action)
  const actions = rest.filter((column) => column.action)
  return (
    <div className="flex flex-col gap-4">
      <table aria-label={label} className="hidden w-full border-separate border-spacing-0 overflow-clip rounded-xl border border-line bg-surface md:table">
        <thead className="bg-table-head">
          <tr>
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cn('border-b border-line px-4 py-3 text-left text-xs font-medium text-muted-ink', column.figures && 'text-right')}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="[&:last-child>td]:border-b-0">
              {columns.map((column, index) => (
                <td key={column.header} className={cn('border-b border-line px-4 py-3 text-sm', column.figures && 'figures text-right')}>
                  {index === 0 && rowHref ? (
                    <Link to={rowHref(row)} className="font-medium">
                      {column.cell(row)}
                    </Link>
                  ) : (
                    column.cell(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label={label} className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => {
          const body = (
            <>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-semibold text-ink">{title?.cell(row)}</span>
                {details.slice(0, 3).map((column) => (
                  <span key={column.header} className={cn('text-sm text-muted-ink', column.figures && 'figures')}>
                    {column.cell(row)}
                  </span>
                ))}
              </span>
              {rowHref && <CaretRightIcon aria-hidden="true" className="size-5 flex-none text-muted-ink" />}
            </>
          )
          const buttons = actions.length > 0 && (
            <span className="flex flex-wrap gap-2">
              {actions.map((column) => (
                <span key={column.header}>{column.cell(row)}</span>
              ))}
            </span>
          )
          const card = 'flex min-h-control items-center gap-3 rounded-xl border border-line bg-surface p-4'
          return (
            <li key={rowKey(row)}>
              {rowHref ? (
                <Link to={rowHref(row)} className={cn(card, 'no-underline hover:border-line-strong')}>
                  {body}
                </Link>
              ) : (
                <div className={cn(card, buttons && 'flex-wrap')}>
                  {body}
                  {buttons && <span className="basis-full">{buttons}</span>}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {onLoadMore && (
        <Button variant="outline" className="self-center" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore ? <Loader label="Cargando" /> : 'Cargar más'}
        </Button>
      )}
    </div>
  )
}
