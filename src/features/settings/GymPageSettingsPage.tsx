import { useRef, useState } from 'react'
import { useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { QrCode } from '@/components/QrCode'
import { RowOperation } from '@/components/RowOperation'
import { Button } from '@/components/ui/button'
import { getPlan, plans, updatePlan, type Plan } from '@/features/catalog/api'
import { Branches } from '@/gym/parts/Branches'
import { Header } from '@/gym/parts/Header'
import { Plans } from '@/gym/parts/Plans'
import { Week } from '@/gym/parts/Week'
import { pagePlans, pageWeek, readOf } from '@/lib/gymPage'
import { optional, outcome, refusalOf, text, type Outcome } from '@/lib/forms'
import { whatsappLink } from '@/lib/whatsapp'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { forgetGymContext } from '@/shell/gymContext'
import { gymPageSettings, updateGymPage, type GymPageSettings } from './api'

const WRITE = { all: ['tenant.update'] }
const PLANS = { all: ['plans.read', 'plans.write'] }
const NUMBER = 'Escribe el número con + y el indicativo del país. En Colombia son 10 números después de +57.'

async function activePlans(): Promise<Plan[]> {
  const found: Plan[] = []
  let cursor: string | undefined
  do {
    const page = await plans({ status: 'ACTIVE', cursor })
    found.push(...page.items)
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return found
}

export async function loader() {
  const mayChoose = can(PLANS, getSession().claims?.perms ?? [])
  const [page, shown, week, choices] = await Promise.all([gymPageSettings(), readOf(pagePlans), readOf(pageWeek), mayChoose ? readOf(activePlans) : undefined])
  return { page, shown, week, choices }
}

export async function action({ request }: ActionFunctionArgs): Promise<Outcome> {
  const form = await request.formData()
  if (form.get('intent') === 'plan') {
    const id = text(form, 'planId')
    return outcome(async () => {
      const { etag } = await getPlan(id)
      await updatePlan(id, { shownOnPage: form.get('shown') === 'true' }, etag ?? '')
    })
  }
  const published = form.get('published') === 'true'
  const result = await outcome(() => updateGymPage({ published, description: optional(form, 'description'), whatsapp: optional(form, 'whatsapp') }), {
    fields: { description: 'Usa 500 letras o menos.', whatsapp: NUMBER },
  })
  if ('ok' in result) forgetGymContext()
  return result
}

function Address({ page }: { page: GymPageSettings }) {
  const [copied, setCopied] = useState('')
  const url = location.origin + page.address
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => setCopied('Enlace copiado.'),
      () => setCopied('No se pudo copiar. Selecciona la dirección y cópiala.'),
    )
  return (
    <section aria-labelledby="compartir" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 print:items-center print:border-0">
      <h2 id="compartir" className="text-lg print:hidden">
        Compartir
      </h2>
      <p className="hidden text-3xl font-semibold print:block">{page.preview.name}</p>
      <div className="flex flex-wrap items-center gap-6 print:flex-col">
        <div className="print:[&>svg]:size-96">
          <QrCode text={url} label={`Código QR de la página de ${page.preview.name}`} />
        </div>
        <div className="flex min-w-0 flex-col items-start gap-3 print:items-center">
          <p className="wrap-anywhere">{url}</p>
          <p className="text-sm text-muted-ink print:hidden">El código abre esta misma dirección. Imprímelo para la entrada o la recepción.</p>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={() => void copy()}>
              Copiar enlace
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              Imprimir el código
            </Button>
            {page.published && (
              <Button asChild variant="outline">
                <a href={page.address} target="_blank" rel="noreferrer" className="text-ink no-underline">
                  Abrir la página
                </a>
              </Button>
            )}
          </div>
          <output className="text-sm text-tint-ink print:hidden">{copied}</output>
        </div>
      </div>
    </section>
  )
}

function Settings({ page }: { page: GymPageSettings }) {
  const fetcher = useFetcher<Outcome>()
  const form = useRef<HTMLFormElement>(null)
  const [turning, setTurning] = useState(false)
  const [number, setNumber] = useState(page.whatsapp ?? '')
  const editable = useCan()(WRITE)
  const busy = fetcher.state !== 'idle'
  const refusal = refusalOf(fetcher.data)
  const saved = !busy && fetcher.data !== undefined && !refusal

  function send(published: boolean) {
    const data = new FormData(form.current ?? undefined)
    data.set('published', String(published))
    void fetcher.submit(data, { method: 'post' })
  }

  return (
    <>
      <section aria-labelledby="estado" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="estado" className="text-lg">
            {page.published ? 'La página está encendida' : 'La página está apagada'}
          </h2>
          {page.published ? <StatusBadge tone="positive">Pública</StatusBadge> : <StatusBadge tone="neutral">Solo la ve tu equipo aquí</StatusBadge>}
        </div>
        <p className="max-w-prose text-muted-ink">
          {page.published ? 'Cualquiera con el enlace la ve y puede registrarse como cliente.' : 'Quien abra el enlace ve que no está disponible, y nadie puede registrarse en línea.'}
        </p>
        <Action type="button" variant="outline" needs={WRITE} disabled={busy} onClick={() => setTurning(true)}>
          {page.published ? 'Apagar la página' : 'Encender la página'}
        </Action>
      </section>

      <section aria-labelledby="textos" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
        <h2 id="textos" className="text-lg">
          Textos y contacto
        </h2>
        <form
          ref={form}
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            send(page.published)
          }}
        >
          <fieldset disabled={!editable} className="flex flex-col gap-4">
            <TextAreaField
              name="description"
              label="Descripción (opcional)"
              rows={4}
              maxLength={500}
              hint="Unas frases sobre el gimnasio. Hasta 500 letras."
              defaultValue={page.description ?? ''}
              error={refusal?.fields.description}
            />
            <TextField
              name="whatsapp"
              label="WhatsApp (opcional)"
              type="tel"
              maxLength={40}
              hint="Con el indicativo del país, como +57 300 123 4567. Si lo dejas vacío, se muestra el teléfono del gimnasio."
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              error={refusal?.fields.whatsapp}
            />
          </fieldset>
          {number.trim() !== '' && (
            <p className="text-sm">
              <a href={whatsappLink(number, page.preview.name)} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center">
                Probar el número: abre la conversación en WhatsApp
              </a>
            </p>
          )}
          <FormMessage message={refusal?.form} />
          <div className="flex items-center gap-3">
            <Action type="submit" needs={WRITE} disabled={busy}>
              {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar textos'}
            </Action>
            <output className="text-sm text-tint-ink">{saved ? 'Guardado.' : ''}</output>
          </div>
        </form>
      </section>

      <ConfirmDialog
        open={turning}
        title={page.published ? '¿Apagar la página?' : '¿Encender la página?'}
        confirmLabel={page.published ? 'Apagar' : 'Encender'}
        onCancel={() => setTurning(false)}
        onConfirm={() => {
          setTurning(false)
          send(!page.published)
        }}
      >
        {page.published ? (
          <p>El enlace deja de mostrarla y nadie más puede registrarse en línea. Quienes ya son clientes entran igual.</p>
        ) : (
          <div className="flex flex-col gap-2">
            <p>Cualquiera en internet podrá ver:</p>
            <ul className="list-disc pl-5">
              <li>El nombre, la descripción y el contacto del gimnasio.</li>
              <li>Las sedes abiertas, con dirección y teléfono.</li>
              <li>Los planes que elegiste mostrar, con precio, y la cuota de inscripción.</li>
              <li>Las clases de los próximos siete días, sin instructor ni cupos.</li>
            </ul>
            <p>También podrá registrarse como cliente. No se muestra nada de tus clientes ni de tu equipo.</p>
          </div>
        )}
      </ConfirmDialog>
    </>
  )
}

function PlanChoice({ choices }: { choices: NonNullable<ReturnType<typeof useLoaderData<typeof loader>>['choices']> }) {
  return (
    <section aria-labelledby="planes-pagina" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <h2 id="planes-pagina" className="text-lg">
        Planes en la página
      </h2>
      {choices.status !== 'ready' && <p className="text-muted-ink">No pudimos traer los planes. Recarga en un momento.</p>}
      {choices.status === 'ready' && choices.data.length === 0 && <p className="text-muted-ink">Aún no hay planes activos.</p>}
      {choices.status === 'ready' && (
        <ul className="flex flex-col divide-y divide-line">
          {choices.data.map((plan) => (
            <li key={plan.planId} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium wrap-anywhere">{plan.name}</span>
                <span className="text-sm text-muted-ink">
                  {plan.shownOnPage ? (plan.branchIds.length === 0 ? 'Elegido, pero ninguna sede lo vende todavía' : 'Se muestra') : 'No se muestra'}
                </span>
              </span>
              <RowOperation needs={PLANS} values={{ intent: 'plan', planId: plan.planId, shown: String(!plan.shownOnPage) }}>
                {plan.shownOnPage ? 'Ocultar' : 'Mostrar'}
                <span className="sr-only"> {plan.name}</span>
              </RowOperation>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function Component() {
  const { page, shown, week, choices } = useLoaderData<typeof loader>()
  const { revalidate } = useRevalidator()
  const again = () => void revalidate()
  const gym = page.preview
  return (
    <>
      <div className="print:hidden">
        <PageHeader title="Página del gimnasio" description="Lo que ve quien todavía no es cliente, y donde puede registrarse." />
      </div>
      <div className="flex flex-col gap-6 print:hidden">
        <Settings page={page} />
        {choices && <PlanChoice choices={choices} />}
      </div>
      <Address page={page} />
      <section aria-labelledby="vista-previa" className="flex flex-col gap-3 print:hidden">
        <h2 id="vista-previa" className="text-lg">
          Vista previa
        </h2>
        <p className="text-sm text-muted-ink">Así se ve con lo que hay guardado.</p>
        <div className="overflow-hidden rounded-xl border border-line-strong bg-ground">
          <Header gym={gym} heading="h3" />
          <div className="flex flex-col gap-10 px-5 py-8">
            <Plans gym={gym} reading={{ read: shown, again }} />
            <Week gym={gym} reading={{ read: week, again }} />
            <Branches branches={gym.branches} />
          </div>
        </div>
      </section>
    </>
  )
}
