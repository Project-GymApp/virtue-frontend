import { useCallback, useEffect, useState } from 'react'
import { signupOptions, type SignupOptions } from './api'

export type Options = { status: 'loading' } | { status: 'failed' } | ({ status: 'ready' } & SignupOptions)

/** What is on offer now, read on each visit (FR-002). `read` asks again. */
export function useOptions() {
  const [options, setOptions] = useState<Options>({ status: 'loading' })
  const read = useCallback(
    (signal?: AbortSignal) =>
      void signupOptions(signal).then(
        (data) => setOptions({ status: 'ready', ...data }),
        () => signal?.aborted || setOptions({ status: 'failed' }),
      ),
    [],
  )

  useEffect(() => {
    const abort = new AbortController()
    read(abort.signal)
    return () => abort.abort()
  }, [read])

  return { options, read: () => read() }
}
