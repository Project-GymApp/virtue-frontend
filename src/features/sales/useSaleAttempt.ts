import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { attempts, submit, type Outcome } from './saleAttempt'

export type SaleState<R> = { name: 'idle' } | { name: 'sending'; resending: boolean } | Outcome<R>

export function useSaleAttempt<B, R>(id: string, send: (body: B, key: string) => Promise<R>) {
  const [state, setState] = useState<SaleState<R>>(() => (attempts.find(id) ? { name: 'unknown' } : { name: 'idle' }))
  const open = useRef(state.name === 'unknown')

  async function run(attempt: ReturnType<typeof attempts.start<B>>) {
    open.current = true
    setState({ name: 'sending', resending: false })
    const outcome = await submit(attempt, send, () => setState({ name: 'sending', resending: true }))
    if (outcome.name !== 'unknown') {
      attempts.end(id)
      open.current = false
    }
    setState(outcome)
    return outcome
  }

  const blocker = useBlocker(() => open.current)
  const leavingUnsure = state.name === 'unknown' || state.name === 'sending'
  useEffect(() => {
    if (!leavingUnsure) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [leavingUnsure])

  return {
    state,
    confirm: (body: B) => run(attempts.start(id, body)),
    retry: () => {
      const attempt = attempts.find<B>(id)
      return attempt ? run(attempt) : Promise.resolve(undefined)
    },
    pending: () => attempts.find<B>(id)?.body,
    blocker,
  }
}
