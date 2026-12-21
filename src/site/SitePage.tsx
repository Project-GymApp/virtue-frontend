import type { Icon } from '@phosphor-icons/react'
import {
  CalendarDotsIcon,
  ChartBarIcon,
  CurrencyCircleDollarIcon,
  IdentificationCardIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '@phosphor-icons/react/ssr'
import { Button } from '@/components/ui/button'
import { Plans } from './Plans'
import { SiteFrame } from './SiteFrame'

// `/`: what Virtue does for a gym. Every statement and picture is of something that exists (FR-003):
// the screens of `src/features` and `src/client`.

const WORK: { icon: Icon; title: string; text: string }[] = [
  { icon: UsersIcon, title: 'Clientes', text: 'Una ficha para cada persona, con los datos que tu gimnasio necesite, y una búsqueda por nombre o documento.' },
  { icon: IdentificationCardIcon, title: 'Membresías', text: 'Planes con su duración, su precio y las sedes donde se venden, y promociones con fecha. Inscribes y renuevas en la recepción.' },
  { icon: CurrencyCircleDollarIcon, title: 'Cobros y pagos', text: 'Cada venta con su pago o su saldo pendiente, tus formas de pago y el recibo listo para imprimir.' },
  { icon: CalendarDotsIcon, title: 'Horario y reservas', text: 'Clases con cupo, sede e instructor, sueltas o que se repiten cada semana. Tu equipo y tus clientes reservan.' },
  { icon: ChartBarIcon, title: 'Reportes', text: 'Pagos, membresías, clientes y sedes en el período que elijas, y exportaciones para trabajar los datos aparte.' },
  { icon: ShieldCheckIcon, title: 'Sedes y equipo', text: 'Varias sedes en la misma cuenta y roles que deciden qué ve y qué hace cada persona.' },
]

const shot = (name: string, widths: number[]) => ({
  src: `/site/${name}-${widths[0]}.webp`,
  srcSet: widths.map((width) => `/site/${name}-${width}.webp ${width}w`).join(', '),
})

function Caption() {
  return <figcaption className="text-sm">Pantalla real de Virtue con datos de ejemplo.</figcaption>
}

export function SitePage() {
  return (
    <SiteFrame>
      <section className="on-pine bg-pine text-white">
        <div className="mx-auto grid max-w-[1120px] items-center gap-10 px-5 py-14 lg:grid-cols-[5fr_7fr] lg:py-20">
          <div className="flex flex-col items-start gap-5">
            <h1 className="text-[2.25rem] leading-[1.1] tracking-[-0.03em] text-balance sm:text-[2.75rem]">El sistema para llevar tu gimnasio</h1>
            <p className="max-w-prose text-lg text-on-pine">
              Clientes, membresías, cobros, clases y reportes en un solo lugar. Tu equipo trabaja desde el navegador y tus clientes ven lo suyo desde el celular.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button asChild className="bg-white text-pine hover:bg-mint-light">
                <a href="/registro" className="text-pine no-underline hover:text-pine">
                  Registrar mi gimnasio
                </a>
              </Button>
              <a href="#planes" className="inline-flex min-h-control items-center text-white underline underline-offset-4 hover:text-mint-light">
                Ver los planes
              </a>
            </div>
            <p className="text-sm text-on-pine">Por ahora no se cobra.</p>
          </div>
          <figure className="flex flex-col gap-2 text-on-pine">
            <img
              {...shot('equipo', [640, 1280])}
              sizes="(min-width: 1024px) 620px, 100vw"
              width={1280}
              height={800}
              alt="La pantalla de inicio del equipo: clientes activos, inscripciones, ingresos y membresías por vencer"
              className="h-auto w-full rounded-xl border border-pine-line"
            />
            <Caption />
          </figure>
        </div>
      </section>

      <section aria-labelledby="hace-titulo" className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 py-14 lg:py-20">
        <h2 id="hace-titulo" className="text-2xl">
          Lo que haces con Virtue
        </h2>
        <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {WORK.map(({ icon: WorkIcon, title, text }) => (
            <li key={title} className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2.5 text-lg">
                <WorkIcon aria-hidden="true" className="size-6 flex-none text-pine" />
                {title}
              </h3>
              <p className="text-muted-ink">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="clientes-titulo" className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-[1120px] items-center gap-10 px-5 py-14 sm:grid-cols-[1fr_auto] lg:py-20">
          <div className="flex flex-col gap-4">
            <h2 id="clientes-titulo" className="text-2xl">
              Tus clientes también entran
            </h2>
            <p className="max-w-prose text-muted-ink">
              Cada cliente con correo puede tener su propio acceso. Desde el celular mira hasta cuándo va su membresía, revisa sus pagos, reserva sus clases y corrige sus datos. Puede
              instalarlo como una aplicación, sin pasar por una tienda.
            </p>
          </div>
          <figure className="flex w-full max-w-[280px] flex-col gap-2 justify-self-center text-muted-ink">
            <img
              {...shot('cliente', [320, 640])}
              sizes="280px"
              width={640}
              height={1244}
              loading="lazy"
              alt="El área de un cliente en el celular: su plan, hasta cuándo va y sus cobros pendientes"
              className="h-auto w-full rounded-xl border border-line"
            />
            <Caption />
          </figure>
        </div>
      </section>

      <section id="planes" aria-labelledby="planes-titulo" className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 py-14 lg:py-20">
        <div className="flex flex-col gap-2">
          <h2 id="planes-titulo" className="text-2xl">
            Planes
          </h2>
          <p className="max-w-prose text-muted-ink">
            <strong className="font-semibold text-ink">Por ahora no se cobra:</strong> registras tu gimnasio y lo usas sin pagar. Los precios están para que sepas cuánto vale cada plan.
          </p>
        </div>
        <Plans />
      </section>

      <section aria-labelledby="empezar-titulo" className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-[1120px] gap-10 px-5 py-14 sm:grid-cols-2">
          <div className="flex flex-col items-start gap-3">
            <h2 id="empezar-titulo" className="text-xl">
              ¿Tienes un gimnasio?
            </h2>
            <p className="text-muted-ink">Llenas un formulario, confirmas desde tu correo, eliges tu contraseña y entras como dueño o dueña de la cuenta.</p>
            <Button asChild>
              <a href="/registro" className="text-white no-underline hover:text-white">
                Registrar mi gimnasio
              </a>
            </Button>
          </div>
          <div className="flex flex-col items-start gap-3">
            <h2 className="text-xl">¿Tu gimnasio ya usa Virtue?</h2>
            <p className="text-muted-ink">Entra con el código corto de tu gimnasio, seas parte del equipo o cliente.</p>
            <Button asChild variant="outline">
              <a href="/entrar" className="text-ink no-underline">
                Entrar a mi gimnasio
              </a>
            </Button>
          </div>
        </div>
      </section>
    </SiteFrame>
  )
}
