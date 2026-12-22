import { Refusal } from './problem'

export const TIMEOUT_MS = 15_000

export async function exchange(url: string, request: () => RequestInit, reads = (request().method ?? 'GET') === 'GET'): Promise<Response> {
  const send = async () => {
    const init = request()
    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS)
    try {
      return await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout.signal]) : timeout.signal })
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    return await send()
  } catch (error) {
    if (request().signal?.aborted) throw error
    if (!reads) throw new Refusal({ status: 0, type: 'no-answer' })
  }
  try {
    return await send()
  } catch (error) {
    if (request().signal?.aborted) throw error
    throw new Refusal({ status: 0, type: 'unreachable' })
  }
}

export async function dataOf<T>(response: Response): Promise<T> {
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}
