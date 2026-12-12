import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, SelectField, TextField } from '@/components/fields'
import { Loader, PageHeader, Unavailable } from '@/components/page'
import { DOCUMENT_TYPES } from '@/features/clients/api'
import { positions } from '@/features/settings/api'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useCan } from '@/session/can'
import { useShellData, useWorkingBranch } from '@/shell/gymContext'
import { getEmployee, registerEmployee, setEmployeeActive, setEmployeeBranch, updateEmployee, type Employee } from './api'
import { EmployeeHeader } from './EmployeeHeader'

// `/personal/nuevo` and `/personal/:staffId` (FR-050, US7-4). People keeps an employee's job title,
// hire date and main branch here; what they may do in Virtue is their access (roles), not their title.
// Deactivating ends their access within the access token's lifetime, not at once.

export async function loader({ params }: LoaderFunctionArgs) {
  const [employee, titles] = await Promise.all([
    params.staffId ? getEmployee(params.staffId) : undefined,
    positions().catch((error: unknown) => {
      if (error instanceof Refusal) return null
      throw error
    }),
  ])
  return { employee, titles }
}

type Result = FormRefusal & { section?: string }

const MESSAGES = {
  rules: {
    'profile-already-exists': ['documentNumber', 'Esta persona ya es empleado del gimnasio.'],
    'already-registered': ['documentNumber', 'Ya hay una persona con este documento o este correo.'],
  },
  types: { 'rule-violated': 'El cargo elegido está inactivo, o la persona está inactiva. Elige otro cargo o reactívala.' },
  fields: {
    firstName: 'Escribe los nombres.',
    lastName: 'Escribe los apellidos.',
    documentNumber: 'Escribe el número de documento.',
    email: 'Escribe un correo válido.',
    positionId: 'Elige un cargo.',
  },
} as const

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response> {
  const form = await request.formData()
  const intent = String(form.get('intent'))
  const id = params.staffId ?? ''
  try {
    switch (intent) {
      case 'create': {
        const { staffId } = await registerEmployee({
          documentType: text(form, 'documentType'),
          documentNumber: text(form, 'documentNumber'),
          firstName: text(form, 'firstName'),
          lastName: text(form, 'lastName'),
          email: optional(form, 'email'),
          phone: optional(form, 'phone'),
          positionId: text(form, 'positionId'),
          hireDate: optional(form, 'hireDate'),
          mainBranchId: optional(form, 'mainBranchId'),
        })
        return redirect(`/personal/${staffId}`)
      }
      case 'update': {
        const current = await getEmployee(id)
        await updateEmployee(id, { positionId: text(form, 'positionId'), hireDate: optional(form, 'hireDate') })
        const branch = text(form, 'mainBranchId')
        if (branch && branch !== current.mainBranchId) await setEmployeeBranch(id, branch)
        break
      }
      default:
        await setEmployeeActive(id, intent === 'activate')
    }
    return { fields: {}, section: intent }
  } catch (error) {
    return { section: intent, ...refusedOr(error, MESSAGES) }
  }
}

function EmploymentFields({ employee, titles, refusal }: { employee?: Employee; titles: { positionId: string; name: string; status: string }[]; refusal?: Result }) {
  const { branches } = useShellData()
  const workingBranch = useWorkingBranch()
  // An inactive title cannot be given to anyone new; whoever holds it keeps it.
  const offered = titles.filter((t) => t.status === 'ACTIVE' || t.positionId === employee?.positionId)
  const branchChoices = branches.filter((b) => b.branchId !== employee?.mainBranchId)
  const ownBranch = employee?.mainBranchId ? [[employee.mainBranchId, branches.find((b) => b.branchId === employee.mainBranchId)?.name ?? 'Sede cerrada'] as const] : []
  return (
    <>
      <SelectField
        name="positionId"
        label="Cargo"
        required
        hint="Dice qué hace. Lo que puede hacer en Virtue lo dan los roles."
        defaultValue={employee?.positionId ?? ''}
        error={refusal?.fields.positionId}
        options={[...(employee?.positionId ? [] : [['', 'Elige un cargo'] as const]), ...offered.map((t) => [t.positionId, t.name] as const)]}
      />
      <SelectField
        name="mainBranchId"
        label={employee ? 'Sede principal' : 'Sede principal (opcional)'}
        defaultValue={employee?.mainBranchId ?? (employee ? '' : (workingBranch ?? ''))}
        error={refusal?.fields.mainBranchId}
        // People moves an employee to another branch but never leaves them without one once given.
        options={[...(employee?.mainBranchId ? [] : [['', 'Sin sede principal'] as const]), ...ownBranch, ...branchChoices.map((b) => [b.branchId, b.name] as const)]}
      />
      <TextField name="hireDate" label="Fecha de ingreso (opcional)" type="date" defaultValue={employee?.hireDate ?? ''} />
    </>
  )
}

export function Component() {
  const { employee, titles } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const allowed = useCan()
  const [confirming, setConfirming] = useState(false)

  if (!employee) {
    const refusal = result?.section === 'create' ? result : undefined
    return (
      <>
        <nav aria-label="Ruta" className="text-sm text-muted-ink">
          <Link to="/personal">Personal</Link> / Registrar empleado
        </nav>
        <PageHeader
          title="Registrar empleado"
          description="Queda en el personal sin acceso a Virtue. Desde su ficha le das roles y le envías el correo para crear su contraseña."
        />
        {titles === null ? (
          <Unavailable what="Los cargos" detail="El servicio de personas no responde; sin cargo no se puede registrar a nadie." />
        ) : (
          <Form method="post" className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5" noValidate>
            <input type="hidden" name="intent" value="create" />
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-lg">Datos personales</legend>
              <TextField name="firstName" label="Nombres" required maxLength={100} autoComplete="off" error={refusal?.fields.firstName} />
              <TextField name="lastName" label="Apellidos" required maxLength={100} autoComplete="off" error={refusal?.fields.lastName} />
              <SelectField name="documentType" label="Tipo de documento" required options={DOCUMENT_TYPES} />
              <TextField name="documentNumber" label="Número de documento" required maxLength={30} autoComplete="off" error={refusal?.fields.documentNumber} />
              <TextField
                name="email"
                label="Correo (opcional)"
                type="email"
                autoComplete="off"
                hint="Aquí le llega el correo para entrar a Virtue."
                error={refusal?.fields.email}
              />
              <TextField name="phone" label="Teléfono (opcional)" type="tel" autoComplete="off" />
            </fieldset>
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-lg">En el gimnasio</legend>
              <EmploymentFields titles={titles} refusal={refusal} />
            </fieldset>
            <FormMessage message={refusal?.form} />
            <div className="flex gap-2">
              <Action type="submit" needs={{ all: ['staff.create'] }} disabled={busy}>
                {busy ? <Loader label="Registrando" tone="button" /> : 'Registrar'}
              </Action>
              <Action to="/personal" variant="outline">
                Cancelar
              </Action>
            </div>
          </Form>
        )}
      </>
    )
  }

  const active = employee.status === 'ACTIVE'
  const refusal = result?.section === 'update' ? result : undefined
  const editable = allowed({ all: ['staff.update'] })
  const name = `${employee.firstName} ${employee.lastName}`

  return (
    <>
      <EmployeeHeader employee={employee} current="Datos" />

      <section aria-labelledby="datos" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 id="datos" className="text-lg">
          Datos personales
        </h2>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          {[
            ['Nombre', name],
            ['Correo', employee.email ?? 'Sin correo'],
            ['Teléfono', employee.phone ?? '—'],
          ].map(([term, value]) => (
            <div key={term}>
              <dt className="text-sm text-muted-ink">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Form
        key={`${employee.positionId}:${employee.mainBranchId}:${employee.hireDate}`}
        method="post"
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
        noValidate
      >
        <input type="hidden" name="intent" value="update" />
        <h2 className="text-lg">En el gimnasio</h2>
        {titles === null ? (
          <Unavailable what="Los cargos" detail="El servicio de personas no responde." />
        ) : (
          <fieldset disabled={!editable || !active} className="grid gap-4 sm:grid-cols-3">
            <EmploymentFields employee={employee} titles={titles} refusal={refusal} />
          </fieldset>
        )}
        <FormMessage message={refusal?.form} />
        {result?.section === 'update' && !result.form && Object.keys(result.fields).length === 0 && <output className="text-sm text-tint-ink">Guardado.</output>}
        {active && titles !== null && (
          <div>
            <Action type="submit" needs={{ all: ['staff.update'] }} disabled={busy}>
              {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar'}
            </Action>
          </div>
        )}
      </Form>

      <section aria-labelledby="estado" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 id="estado" className="text-lg">
          {active ? 'Desactivar' : 'Reactivar'}
        </h2>
        <p className="text-sm text-muted-ink">
          {active
            ? 'Para quien deja de trabajar en el gimnasio. Deja de poder entrar a Virtue y su historia se conserva.'
            : 'Vuelve al personal activo. Para entrar a Virtue necesita que le des acceso de nuevo.'}
        </p>
        <FormMessage message={result?.section === 'deactivate' || result?.section === 'activate' ? result.form : undefined} />
        <Action type="button" variant={active ? 'destructive' : 'outline'} needs={{ all: ['staff.update'] }} onClick={() => setConfirming(true)}>
          {active ? 'Desactivar empleado' : 'Reactivar empleado'}
        </Action>
      </section>

      <ConfirmDialog
        open={confirming}
        title={active ? `¿Desactivar a ${name}?` : `¿Reactivar a ${name}?`}
        confirmLabel={active ? 'Desactivar empleado' : 'Reactivar empleado'}
        destructive={active}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void submit({ intent: active ? 'deactivate' : 'activate' }, { method: 'post' })
        }}
      >
        {active
          ? `${name} no podrá volver a entrar a Virtue. Si tiene una sesión abierta, la pierde en máximo 10 minutos, no al instante. Su historia se conserva.`
          : 'Vuelve al personal activo. Al desactivarlo se borró su contraseña: para entrar a Virtue, dale acceso otra vez desde su pestaña de acceso.'}
      </ConfirmDialog>
    </>
  )
}
