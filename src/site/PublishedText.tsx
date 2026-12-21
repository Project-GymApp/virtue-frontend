import type { ReactNode } from 'react'
import { SiteFrame } from './SiteFrame'
import type { TERMS } from './texts'

/** A text Virtue publishes, with its version and date, and a notice while the owner has not approved it. */
export function PublishedText({ title, text, children }: { title: string; text: typeof TERMS; children: ReactNode }) {
  return (
    <SiteFrame>
      <article className="mx-auto flex max-w-[44rem] flex-col gap-4 px-5 py-12 leading-relaxed [&_h2]:mt-5 [&_h2]:text-xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
        <h1 className="text-3xl">{title}</h1>
        <p className="text-sm text-muted-ink">
          Versión {text.version} · {text.date}
        </p>
        {text.draft && (
          <p role="note" className="rounded-xl border border-line bg-warning p-4 text-warning-ink">
            <strong className="font-semibold">Borrador.</strong> Este texto todavía no está aprobado. Lo que aparece entre corchetes está por completar.
          </p>
        )}
        {children}
      </article>
    </SiteFrame>
  )
}
