import type { ReactNode } from 'react'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { CONTACT_EMAIL } from './contact'

/** Around every page of the site: the way into a gym on top, the published texts and the contact below. */
export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-5 py-3">
          <a href="/" aria-label="Virtue, inicio" className="inline-flex min-h-control items-center no-underline">
            <Logo size={26} />
          </a>
          <Button asChild variant="outline">
            <a href="/entrar" className="text-ink no-underline">
              Entrar a mi gimnasio
            </a>
          </Button>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-start justify-between gap-x-10 gap-y-5 px-5 py-8 text-sm">
          <section id="contacto" aria-labelledby="contacto-titulo" className="flex flex-col gap-1">
            <h2 id="contacto-titulo" className="text-base">
              Contacto
            </h2>
            {CONTACT_EMAIL ? (
              <p>
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              </p>
            ) : (
              <p className="text-muted-ink">Pendiente: aquí irá el correo para escribirle a Virtue.</p>
            )}
          </section>
          <nav aria-label="Textos publicados" className="flex flex-wrap gap-x-6">
            <a href="/terminos" className="inline-flex min-h-control items-center">
              Términos del servicio
            </a>
            <a href="/datos-personales" className="inline-flex min-h-control items-center">
              Datos personales
            </a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
