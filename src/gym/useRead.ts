import { useCallback, useEffect, useState } from 'react'
import { Refusal } from '@/lib/problem'

export type Read<T> = { status: 'loading' } | { status: 'failed'; refusal?: Refusal } | { status: 'ready'; data: T }

export interface Reading<T> {
  read: Read<T>
  again: () => void
}

export function useRead<T>(load: (signal?: AbortSignal) => Promise<T>): Reading<T> {
  const [read, setRead] = useState<Read<T>>({ status: 'loading' })
  const start = useCallback(
    (signal?: AbortSignal) =>
      void load(signal).then(
        (data) => signal?.aborted || setRead({ status: 'ready', data }),
        (error: unknown) => signal?.aborted || setRead({ status: 'failed', refusal: error instanceof Refusal ? error : undefined }),
      ),
    [load],
  )

  useEffect(() => {
    const abort = new AbortController()
    start(abort.signal)
    return () => abort.abort()
  }, [start])

  const again = useCallback(() => {
    setRead({ status: 'loading' })
    start()
  }, [start])
  return { read, again }
}
