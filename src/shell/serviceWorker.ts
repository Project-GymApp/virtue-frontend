import { useSyncExternalStore } from 'react'

// The installed client's worker (research R-815): registered in the built client only. A new version
// waits until the person accepts it, then the page reloads on it.

const CHECK_EVERY_MS = 30 * 60_000

let waiting: ServiceWorker | null = null
const listeners = new Set<() => void>()

function offer(worker: ServiceWorker) {
  waiting = worker
  for (const listener of listeners) listener()
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('/sw.js').then((registration) => {
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting)
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing
      worker?.addEventListener('statechange', () => {
        // The first install has no controller: nothing to replace, nothing to offer.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker)
      })
    })
    // A long shift never navigates the whole page; ask now and then whether a version was published.
    setInterval(() => void registration.update(), CHECK_EVERY_MS)
  })
}

export function useWaitingVersion() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => waiting,
  )
}

export function activateWaitingVersion() {
  if (!waiting) return
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  waiting.postMessage('activate')
}
