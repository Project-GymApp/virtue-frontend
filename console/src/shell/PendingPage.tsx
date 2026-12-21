import { useMatches } from 'react-router'
import { PageHeader } from '@/components/page'

/** An area whose screens come with a later story. */
export function PendingPage() {
  const title = (useMatches().at(-1)?.handle as { title?: string } | undefined)?.title ?? ''
  return <PageHeader title={title} description="Esta pantalla llega en una próxima entrega." />
}
