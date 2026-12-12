import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, SelectField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { forgetGymContext, useShellData } from '@/shell/gymContext'
import { activeStaff, assignedTo, createBranch, getBranch, movePeople, setBranchActive, setManager, updateBranch, type BranchFields } from './api'

// `/sedes/nueva` and `/sedes/:branchId` (FR-041, US6-3): a branch's details, its manager, closing and
// reopening it. Organization closes a branch without asking People, so this screen asks: who still has
// it as main branch, and offers to move them to an open one.

const perms = () => getSession().claims?.perms ?? []
const optionalRead = <T,>(perm: string, read: () => Promise<T>) =>
  can({ all: [perm] }, perms())
    ? read().catch((error: unknown) => {
        if (error instanceof Refusal) return null
        throw error
      })
    : Promise.resolve(undefined)

export async function loader({ params }: LoaderFunctionArgs) {
  if (!params.branchId) return { branch: undefined, staff: undefined, people: undefined }
  const [branch, staff, people] = await Promise.all([
    getBranch(params.branchId),
    optionalRead('staff.read', activeStaff),
    optionalRead('users.read', () => assignedTo(params.branchId ?? '')),
  ])
  return { branch, staff, people }
}

type Result = FormRefusal & { section?: string; moved?: number }

const FIELDS = {
  rules: { 'branch-name-taken': ['name', 'Ya existe una sede con ese nombre.'] },
  fields: { name: 'Escribe el nombre de la sede.', email: 'Escribe un correo válido.', capacity: 'Escribe un número entero de personas.' },
} as const

function fieldsOf(form: FormData): BranchFields {
  const capacity = text(form, 'capacity')
  return {
    name: text(form, 'name'),
    address: optional(form, 'address'),
    city: optional(form, 'city'),
    email: optional(form, 'email'),
    phone: optional(form, 'phone'),
    capacity: capacity === '' ? null : Number(capacity),
  }
}

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response | null> {
  const form = await request.formData()
  const id = params.branchId ?? ''
  const intent = String(form.get('intent'))
  try {
    switch (intent) {
      case 'create': {
        const created = await createBranch(fieldsOf(form))
        forgetGymContext() // the shell's branch choice includes it
        return redirect(`/sedes/${created.branchId}`)
      }
      case 'update':
        await updateBranch(id, fieldsOf(form))
        break
      case 'manager':
        await setManager(id, text(form, 'staffId'))
        break
      case 'move': {
        const ids = (kind: string) => form.getAll(kind).map(String)
        const { moved } = await movePeople(text(form, 'targetBranchId'), ids('clientIds'), ids('staffIds'))
        return { fields: {}, section: intent, moved }
      }
      default:
        await setBranchActive(id, intent === 'activate')
    }
    forgetGymContext()
    return { fields: {}, section: intent }
  } catch (error) {
    if (intent === 'manager' && error instanceof Refusal && error.status === 422) {
      return { section: intent, fields: { staffId: 'Esa persona no es un empleado activo del gimnasio.' } }
    }
    if (intent === 'move' && error instanceof Refusal && error.status === 422) {
      return { section: intent, fields: {}, form: 'No se pudo mover a todos; no se movió a nadie. Si son más de 500 personas, muévelas desde sus fichas.' }
    }
    return {
      section: intent,
      ...refusedOr(error, { ...FIELDS, types: { 'branch-not-active': 'La sede de destino está cerrada; elige una abierta.' } }),
    }
  }
}

function DetailsForm({ intent, branch, result, busy }: { intent: 'create' | 'update'; branch?: BranchFields; result?: Result; busy: boolean }) {
  const refusal = result?.section === intent ? result : undefined
  const editable = useCan()({ all: [intent === 'create' ? 'branches.create' : 'branches.update'] })
  return (
    <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
      <input type="hidden" name="intent" value={intent} />
      <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Nombre" required maxLength={100} defaultValue={branch?.name} error={refusal?.fields.name} />
        <TextField name="city" label="Ciudad (opcional)" maxLength={100} defaultValue={branch?.city ?? ''} />
        <TextField name="address" label="Dirección (opcional)" maxLength={200} defaultValue={branch?.address ?? ''} />
        <TextField name="phone" label="Teléfono (opcional)" type="tel" defaultValue={branch?.phone ?? ''} />
        <TextField name="email" label="Correo (opcional)" type="email" defaultValue={branch?.email ?? ''} error={refusal?.fields.email} />
        <TextField name="capacity" label="Aforo (opcional)" type="number" inputMode="numeric" min={0} step={1} defaultValue={branch?.capacity ?? ''} error={refusal?.fields.capacity} />
      </fieldset>
      <FormMessage message={refusal?.form} />
      {intent === 'update' && result?.section === 'update' && !result.form && Object.keys(result.fields).length === 0 && <output className="text-sm text-tint-ink">Guardado.</output>}
      <div className="flex gap-2">
        <Action type="submit" needs={{ all: [intent === 'create' ? 'branches.create' : 'branches.update'] }} disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : intent === 'create' ? 'Crear sede' : 'Guardar cambios'}
        </Action>
      </div>
    </Form>
  )
}

export function Component() {
  const { branch, staff, people } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const allowed = useCan()
  const { branches } = useShellData()
  const [closing, setClosing] = useState(false)

  if (!branch) {
    return (
      <>
        <nav aria-label="Ruta" className="text-sm text-muted-ink">
          <Link to="/sedes">Sedes</Link> / Nueva
        </nav>
        <PageHeader title="Nueva sede" />
        <DetailsForm intent="create" result={result} busy={busy} />
      </>
    )
  }

  const open = branch.status === 'ACTIVE'
  const refusalOf = (section: string) => (result?.section === section ? result : undefined)
  const clients = people?.filter((p) => p.profileType === 'CLIENT') ?? []
  const employees = people?.filter((p) => p.profileType === 'STAFF') ?? []
  const mayMoveClients = allowed({ all: ['clients.update'] })
  const mayMoveStaff = allowed({ all: ['staff.update'] })
  const targets = branches.filter((b) => b.branchId !== branch.branchId)
  const whoStays = `${clients.length} ${clients.length === 1 ? 'cliente' : 'clientes'} y ${employees.length} ${employees.length === 1 ? 'empleado' : 'empleados'}`

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/sedes">Sedes</Link> / {branch.name}
      </nav>
      <PageHeader title={branch.name} description={open ? <StatusBadge tone="positive">Abierta</StatusBadge> : <StatusBadge tone="neutral">Cerrada</StatusBadge>} />

      <DetailsForm key={`${branch.name}:${result?.section}`} intent="update" branch={branch} result={result} busy={busy} />

      <section aria-labelledby="encargado" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 id="encargado" className="text-lg">
          Encargado
        </h2>
        {staff === null && <Unavailable what="La lista de empleados" detail="El servicio de personas no responde." />}
        {staff === undefined && <p className="text-sm text-muted-ink">No tienes permiso para ver los empleados.</p>}
        {staff && (
          <Form method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="intent" value="manager" />
            <SelectField
              name="staffId"
              label="Empleado a cargo"
              className="min-w-64"
              disabled={!allowed({ all: ['branches.update'] })}
              defaultValue={branch.managerStaffId ?? ''}
              error={refusalOf('manager')?.fields.staffId}
              required
              // Organization replaces a manager but never leaves a branch without one once named.
              options={[...(branch.managerStaffId ? [] : [['', 'Elige un empleado'] as const]), ...staff.map((s) => [s.staffId, `${s.firstName} ${s.lastName}`] as const)]}
            />
            <Action type="submit" variant="outline" needs={{ all: ['branches.update'] }} disabled={busy}>
              Asignar encargado
            </Action>
            <FormMessage message={refusalOf('manager')?.form} />
          </Form>
        )}
      </section>

      <section aria-labelledby="personas" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 id="personas" className="text-lg">
          Personas con esta sede como principal
        </h2>
        {people === null && <Unavailable what="Quién tiene esta sede" detail="El servicio de personas no responde. No significa que no haya nadie." />}
        {people === undefined && <p className="text-sm text-muted-ink">No tienes permiso para ver a quién tiene asignada esta sede.</p>}
        {people && <p>{people.length === 0 ? 'Nadie tiene esta sede como principal.' : `${whoStays}.`}</p>}
        {refusalOf('move') && !refusalOf('move')?.form && <output className="text-sm text-tint-ink">Se movieron {result?.moved} personas.</output>}
        {people && people.length > 0 && (mayMoveClients || mayMoveStaff) && (
          <Form method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="intent" value="move" />
            {mayMoveClients && clients.map((p) => <input key={p.profileId} type="hidden" name="clientIds" value={p.profileId} />)}
            {mayMoveStaff && employees.map((p) => <input key={p.profileId} type="hidden" name="staffIds" value={p.profileId} />)}
            <SelectField name="targetBranchId" label="Moverlas a" className="min-w-64" required options={targets.map((b) => [b.branchId, b.name] as const)} />
            <Action type="submit" variant={open ? 'outline' : 'default'} disabled={busy || targets.length === 0}>
              Mover a todas
            </Action>
            <FormMessage message={refusalOf('move')?.form} />
          </Form>
        )}
      </section>

      <section aria-labelledby="estado" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 id="estado" className="text-lg">
          {open ? 'Cerrar sede' : 'Reabrir sede'}
        </h2>
        <p className="text-sm text-muted-ink">
          {open
            ? 'Una sede cerrada no se borra: su historial se conserva y deja de ofrecerse para vender.'
            : 'Vuelve a ofrecerse para vender y para asignar personas.'}
        </p>
        <FormMessage message={refusalOf('deactivate')?.form ?? refusalOf('activate')?.form} />
        <Action type="button" variant={open ? 'destructive' : 'outline'} needs={{ all: ['branches.update'] }} onClick={() => setClosing(true)}>
          {open ? 'Cerrar sede' : 'Reabrir sede'}
        </Action>
      </section>

      <ConfirmDialog
        open={closing}
        title={open ? `¿Cerrar ${branch.name}?` : `¿Reabrir ${branch.name}?`}
        confirmLabel={open ? 'Cerrar sede' : 'Reabrir sede'}
        destructive={open}
        busy={busy}
        onCancel={() => setClosing(false)}
        onConfirm={() => {
          setClosing(false)
          void submit({ intent: open ? 'deactivate' : 'activate' }, { method: 'post' })
        }}
      >
        {open && people && people.length > 0
          ? `${whoStays} la tienen como sede principal. Cerrarla no los cambia de sede; después puedes moverlos a otra abierta desde esta pantalla.`
          : open
            ? 'Deja de ofrecerse para vender. Puedes reabrirla cuando quieras.'
            : 'Vuelve a ofrecerse para vender.'}
      </ConfirmDialog>
    </>
  )
}
