import { Suspense, useId, type ReactNode } from 'react'
import { Await, Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { RowOperation } from '@/components/RowOperation'
import { PageHeader, Skeleton, StatusBadge, Unavailable } from '@/components/page'
import { DateText, Money } from '@/components/values'
import { clientBookings, dayLabel, type ClientBooking } from '@/features/scheduling/api'
import { todayIn } from '@/lib/format'
import { outcome, text, type Outcome } from '@/lib/forms'
import { can } from '@/session/can'
import { getSession } from '@/session/session'
import { useGym, useShellData } from '@/shell/gymContext'
import { GENDERS, checkDocument, documentOf, getClient, givePortalAccess, personFields, portalAccess, withdrawPortalAccess, type Client, type DocumentMatch, type PersonField } from './api'
import { clientMemberships, pendingCharges, recentPayments, type Charge, type ClientMemberships, type Payment } from './billing'
import { PortalAccess } from './PortalAccess'

export async function loader({ params }: LoaderFunctionArgs) {
  const clientId = params.clientId ?? ''
  const perms = getSession().claims?.perms ?? []
  const allowed = (perm: string) => can({ all: [perm] }, perms)
  const optional = <T,>(perm: string, load: () => Promise<T>) => (allowed(perm) ? load() : null)
  const memberships = optional('memberships.read', () => clientMemberships(clientId))
  const payments = optional('payments.read', () => recentPayments(clientId))
  return {
    memberships,
    history: memberships || payments ? Promise.all([memberships ?? undefined, payments ?? undefined]) : null,
    charges: optional('payments.read', () => pendingCharges(clientId)),
    bookings: optional('bookings.write', () => clientBookings(clientId, 'upcoming')),
    fields: optional('user_fields.read', () => personFields().catch(() => [])) ?? Promise.resolve([]),
    access: portalAccess(clientId),
    ...(await getClient(clientId).then(({ data, etag }) => ({ client: data, etag }))),
  }
}

const MESSAGES = {
  types: {
    'no-document': 'No tiene documento. Escríbelo en Editar.',
    'client-has-no-email': 'Su ficha no tiene correo. Agrégalo en Editar y vuelve a intentarlo.',
    'access-already-active': 'Ya creó su contraseña. Si la olvidó, la recupera desde la pantalla de entrada con «¿La olvidaste?».',
  },
} as const

export async function action({ params, request }: ActionFunctionArgs): Promise<Outcome> {
  const clientId = params.clientId ?? ''
  const form = await request.formData()
  return outcome(() => {
    switch (form.get('intent')) {
      case 'document-check':
        return checkDocument(clientId, text(form, 'version') || undefined)
      case 'portal-withdraw':
        return withdrawPortalAccess(clientId)
      default:
        return givePortalAccess(clientId)
    }
  }, MESSAGES)
}

function Panel({ title, action: aside, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-lg">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Part<T>({ title, what, data, children }: { title: string; what: string; data: Promise<T> | null; children: (value: T) => ReactNode }) {
  if (!data) return null
  return (
    <Panel title={title}>
      <Suspense fallback={<Skeleton rows={2} label={`Cargando ${what}`} />}>
        <Await resolve={data} errorElement={<Unavailable what={what} detail="El servicio de membresías y pagos no responde. No significa que no haya nada." />}>
          {children}
        </Await>
      </Suspense>
    </Panel>
  )
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from)) / 86_400_000)
}

function CurrentMembership({ data }: { data: ClientMemberships }) {
  const { timezone } = useGym()
  const { branches } = useShellData()
  const current = data.active
  if (!current) return <p className="text-muted-ink">Sin membresía vigente.</p>
  const left = daysBetween(todayIn(timezone), current.endsAt)
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div>
        <dt className="text-sm text-muted-ink">Plan</dt>
        <dd className="font-semibold">{current.plan.name}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Vence</dt>
        <dd>
          <DateText value={current.endsAt} />{' '}
          <StatusBadge tone={left <= 7 ? 'warning' : 'positive'}>{left <= 0 ? 'Vence hoy' : `En ${left} días`}</StatusBadge>
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Desde</dt>
        <dd>
          <DateText value={current.startsAt} />
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Valor pagado</dt>
        <dd>
          <Money amount={current.finalPrice} currency={current.currency} />
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-sm text-muted-ink">Sedes donde puede entrenar</dt>
        <dd>{current.authorizedBranchIds.map((id) => branches.find((b) => b.branchId === id)?.name ?? 'Sede cerrada').join(', ')}</dd>
      </div>
    </dl>
  )
}

function Pending({ charges }: { charges: Charge[] }) {
  if (charges.length === 0) return <p className="text-muted-ink">Al día. Sin cobros pendientes.</p>
  return (
    <ul className="flex flex-col divide-y divide-line">
      {charges.map((charge) => (
        <li key={charge.chargeId} className="flex items-center justify-between gap-3 py-2">
          <span className="flex flex-col">
            <span>{charge.description}</span>
            {charge.dueAt && (
              <span className="text-sm text-muted-ink">
                Vence <DateText value={charge.dueAt} />
              </span>
            )}
          </span>
          <span className="flex items-center gap-2">
            {charge.overdue && <StatusBadge tone="refusal">Vencido</StatusBadge>}
            <Money amount={charge.amount} currency={charge.currency} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function History({ memberships, payments }: { memberships?: ClientMemberships; payments?: { items: Payment[] } }) {
  return (
    <div className="flex flex-col gap-4">
      {memberships && memberships.items.length > 0 && (
        <ul aria-label="Membresías" className="flex flex-col divide-y divide-line">
          {memberships.items.map((m) => (
            <li key={m.membershipId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {m.origin === 'RENEWAL' ? 'Renovación' : 'Inscripción'} · {m.plan.name}
                {m.online && ' · en línea'}
              </span>
              <span className="text-sm text-muted-ink">
                <DateText value={m.startsAt} /> – <DateText value={m.endsAt} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {payments && payments.items.length > 0 && (
        <ul aria-label="Pagos" className="flex flex-col divide-y divide-line">
          {payments.items.map((p) => (
            <li key={p.paymentId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex flex-col">
                <DateText value={p.paidAt} />
                <span className="text-sm text-muted-ink">{p.online && p.means ? `${p.paymentMethodName} con ${p.means}` : p.paymentMethodName}</span>
              </span>
              <span className="flex items-center gap-3">
                <Link to={`/pagos/${p.paymentId}/recibo`} className="figures text-sm">
                  {p.receiptNumber}
                </Link>
                <Money amount={p.amount} currency={p.currency} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {!memberships?.items.length && !payments?.items.length && <p className="text-muted-ink">Todavía no tiene membresías ni pagos.</p>}
    </div>
  )
}

function Details({ client, fields }: { client: Client; fields: PersonField[] }) {
  const rows: [string, ReactNode][] = [
    ['Teléfono', client.phone],
    ['Correo', client.email],
    ['Fecha de nacimiento', client.birthDate && <DateText value={client.birthDate} />],
    ['Género', GENDERS.find(([code]) => code === client.gender)?.[1]],
    ['Dirección', [client.address, client.city].filter(Boolean).join(', ')],
    ['Contacto de emergencia', [client.emergencyContactName, client.emergencyContactPhone].filter(Boolean).join(', ')],
    ['Observaciones', client.notes],
    ...fields.map((field): [string, ReactNode] => {
      const value = client.customFields?.[field.name]
      return [field.label, field.type === 'BOOLEAN' ? (value === 'true' ? 'Sí' : value === 'false' ? 'No' : '') : field.type === 'DATE' && value ? <DateText value={value} /> : value]
    }),
  ]
  const shown = rows.filter(([, value]) => value !== null && value !== undefined && value !== '')
  if (shown.length === 0) return <p className="text-muted-ink">Sin datos de contacto.</p>
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted-ink">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Bookings({ items }: { items: ClientBooking[] }) {
  if (items.length === 0) return <p className="text-muted-ink">Sin clases reservadas.</p>
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((b) => (
        <li key={b.bookingId} className="flex flex-col py-2">
          <span className="font-medium">{b.activityName}</span>
          <span className="text-sm capitalize text-muted-ink">
            {dayLabel(b.localDate)}, {b.startTime}
            {b.branchName && ` · ${b.branchName}`}
          </span>
        </li>
      ))}
    </ul>
  )
}

function SameDocument({ match, editTo, children }: { match: DocumentMatch; editTo: string; children: ReactNode }) {
  return (
    <section aria-label="Documento repetido" className="flex flex-col gap-3 rounded-xl bg-warning px-5 py-4 text-warning-ink">
      <p className="font-semibold">El documento que escribió al registrarse ya es de {match.displayName}.</p>
      <p className="text-sm">
        No lo guardamos en esta ficha. Si es la misma persona, atiéndela en la otra ficha y desactiva esta desde Editar. Si no, corrige el documento.
      </p>
      <div className="flex flex-wrap items-start gap-2">
        {match.clientId ? (
          <Action variant="outline" to={`/clientes/${match.clientId}`}>
            Ver la ficha de {match.displayName}
          </Action>
        ) : (
          match.staffId && (
            <Action variant="outline" to={`/personal/${match.staffId}`}>
              Ver a {match.displayName} en Personal
            </Action>
          )
        )}
        <Action variant="outline" to={editTo}>
          Corregir el documento
        </Action>
        {children}
      </div>
    </section>
  )
}

function OnlineRegistration({ client, children }: { client: Client; children: ReactNode }) {
  return (
    <Panel title="Registro en línea">
      <p>
        Se registró por su cuenta el <DateText value={client.registeredAt} />.
      </p>
      {client.documentCheckedAt ? (
        <p className="text-muted-ink">
          Documento revisado el <DateText value={client.documentCheckedAt} />.
        </p>
      ) : (
        <>
          <p>
            <StatusBadge tone="warning">Documento sin revisar</StatusBadge>
          </p>
          <p className="text-sm text-muted-ink">Compáralo con el original cuando venga. No impide inscribir.</p>
          {children}
        </>
      )}
    </Panel>
  )
}

export function Component() {
  const { client, etag, memberships, history, charges, bookings, fields, access } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const name = `${client.firstName} ${client.lastName}`
  const branch = branches.find((b) => b.branchId === client.mainBranchId)?.name
  const active = client.status === 'ACTIVE'
  const base = `/clientes/${client.clientId}`
  const checked = (
    <RowOperation needs={{ all: ['clients.update'] }} values={{ intent: 'document-check', version: etag ?? '' }}>
      Marcar como revisado
    </RowOperation>
  )

  return (
    <>
      {!active && (
        <output className="block rounded-xl bg-warning px-5 py-4 text-warning-ink">
          Cliente inactivo. Sus datos y su historial se conservan. Reactívalo para venderle de nuevo.
        </output>
      )}
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/clientes">Clientes</Link> / {name}
      </nav>
      <PageHeader
        title={name}
        description={
          <span className="figures">
            {documentOf(client)} · Cliente desde <DateText value={client.registrationDate} />
            {branch && ` · ${branch}`}
          </span>
        }
        actions={
          <>
            <Action variant="outline" to={`${base}/editar`}>
              Editar
            </Action>
            {active && (
              <>
                <Action variant="outline" to={`${base}/cobrar`}>
                  Cobrar
                </Action>
                <Action to={`${base}/renovar`}>Renovar membresía</Action>
                <Action to={`${base}/inscribir`}>Inscribir</Action>
              </>
            )}
          </>
        }
      />

      {client.documentMatch && (
        <SameDocument match={client.documentMatch} editTo={`${base}/editar`}>
          {checked}
        </SameDocument>
      )}

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-5">
          <Part title="Membresía actual" what="Membresía" data={memberships}>
            {(data) => <CurrentMembership data={data} />}
          </Part>
          <Part title="Historial" what="Historial" data={history}>
            {([m, p]) => <History memberships={m} payments={p} />}
          </Part>
        </div>
        <div className="flex flex-col gap-5">
          {client.registeredBy === 'SELF' && <OnlineRegistration client={client}>{!client.documentMatch && client.documentNumber && checked}</OnlineRegistration>}
          <Part title="Pendiente" what="Cobros pendientes" data={charges}>
            {(data) => <Pending charges={data} />}
          </Part>
          <Part title="Reservas" what="Reservas" data={bookings}>
            {(items) => <Bookings items={items} />}
          </Part>
          <PortalAccess access={access} email={client.email ?? null} active={active} />
          <Panel title="Datos del cliente" action={<Action variant="link" to={`${base}/editar`}>Editar</Action>}>
            <Suspense fallback={<Details client={client} fields={[]} />}>
              <Await resolve={fields}>{(resolved) => <Details client={client} fields={resolved} />}</Await>
            </Suspense>
          </Panel>
        </div>
      </div>
    </>
  )
}
