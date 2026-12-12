import { useState } from 'react'

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

/**
 * "Cargar más" after a loader's first page: the next pages are added below it, and a new first page
 * (other filters) starts over. Nothing loads a whole collection (FR-083).
 */
export function useMorePages<T>(first: Page<T>, next: (cursor: string) => Promise<Page<T>>) {
  const [more, setMore] = useState<{ after: Page<T>; items: T[]; nextCursor: string | null }>()
  const [loading, setLoading] = useState(false)
  const current = more?.after === first ? more : undefined
  const rows = current ? [...first.items, ...current.items] : first.items
  const nextCursor = current ? current.nextCursor : first.nextCursor

  const loadMore = async () => {
    if (!nextCursor) return
    setLoading(true)
    try {
      const page = await next(nextCursor)
      setMore({ after: first, items: [...(current?.items ?? []), ...page.items], nextCursor: page.nextCursor })
    } finally {
      setLoading(false)
    }
  }
  return { rows, loadMore: nextCursor ? loadMore : undefined, loading }
}
