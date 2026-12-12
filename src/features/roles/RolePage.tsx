import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { CheckboxField, FormMessage, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { useCan } from '@/session/can'
import { createRole, getRole, permissionCatalog, recomposeRole, renameRole, setRoleActive, type CatalogPermission, type Role } from './api'
import { byArea } from './permissionLabels'

// `/roles/nuevo` and `/roles/:roleId` (FR-051, US7-1): a role's name and the permissions it gives,
// from the catalog grouped by area. The owner role is protected: always every permission, never
// deactivated, so nothing here offers either.

export async function loader({ params }: LoaderFunctionArgs) {
  const [catalog, role] = await Promise.all([permissionCatalog(), params.roleId ? getRole(params.roleId) : undefined])
  return { catalog, role }
}

type Result = FormRefusal & { section?: string }

const MESSAGES = {
  rules: {
    'role-name-taken': ['name', 'Ya existe un rol con ese nombre.'],
    'unknown-permission': ['permissions', 'Uno de los permisos ya no existe; recarga la página.'],
  },
  types: { 'protected-role': 'El rol Dueño está protegido: siempre tiene todos los permisos y no se desactiva.' },
  fields: { name: 'Escribe el nombre del rol.', permissions: 'Revisa los permisos elegidos.' },
} as const

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((code) => b.includes(code))

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response> {
  const form = await request.formData()
  const intent = String(form.get('intent'))
  const fields = { name: text(form, 'name'), description: optional(form, 'description'), permissions: form.getAll('permissions').map(String) }
  try {
    if (intent === 'create') {
      const created = await createRole(fields)
      return redirect(`/roles/${created.roleId}`)
    }
    const id = params.roleId ?? ''
    if (intent === 'update') {
      const role = await getRole(id)
      if (role.name !== fields.name || (role.description ?? null) !== fields.description) await renameRole(id, { name: fields.name, description: fields.description })
      if (!role.protected && !sameSet(role.permissions, fields.permissions)) await recomposeRole(id, fields.permissions)
    } else {
      await setRoleActive(id, intent === 'activate')
    }
    return { fields: {}, section: intent }
  } catch (error) {
    return { section: intent, ...refusedOr(error, MESSAGES) }
  }
}

function Permissions({ catalog, role, error }: { catalog: CatalogPermission[]; role?: Role; error?: string }) {
  const [chosen, setChosen] = useState(() => new Set(role?.protected ? catalog.map((p) => p.code) : (role?.permissions ?? [])))
  const toggle = (code: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(code)
      else next.delete(code)
      return next
    })
  return (
    <fieldset className="flex flex-col gap-4" aria-describedby={error ? 'permisos-error' : undefined}>
      <legend className="text-lg">Permisos</legend>
      <p className="text-sm text-muted-ink">Lo que puede hacer quien tenga este rol.</p>
      {error && (
        <p id="permisos-error" role="alert" className="text-sm text-refusal-ink">
          {error}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {byArea(catalog).map(({ area, items }) => (
          <fieldset key={area} className="flex flex-col gap-2 rounded-lg border border-line p-4">
            <legend className="flex w-full justify-between gap-2 px-1 text-sm font-medium">
              {area}
              <span className="figures font-normal text-muted-ink">
                {items.filter((p) => chosen.has(p.code)).length} de {items.length}
              </span>
            </legend>
            {items.map((p) => (
              <CheckboxField
                key={p.code}
                id={`permiso-${p.code}`}
                name="permissions"
                value={p.code}
                label={p.label}
                checked={chosen.has(p.code)}
                onChange={(event) => toggle(p.code, event.currentTarget.checked)}
              />
            ))}
          </fieldset>
        ))}
      </div>
    </fieldset>
  )
}

export function Component() {
  const { catalog, role } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const writable = useCan()({ all: ['roles.write'] })
  const [confirming, setConfirming] = useState(false)
  const intent = role ? 'update' : 'create'
  const refusal = result?.section === intent ? result : undefined
  const active = role?.status !== 'INACTIVE'

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/roles">Roles</Link> / {role?.name ?? 'Nuevo'}
      </nav>
      <PageHeader
        title={role?.name ?? 'Nuevo rol'}
        description={
          role &&
          (role.protected ? (
            <StatusBadge tone="positive">Protegido</StatusBadge>
          ) : active ? (
            <StatusBadge tone="positive">Activo</StatusBadge>
          ) : (
            <StatusBadge tone="neutral">Inactivo</StatusBadge>
          ))
        }
      />

      {role?.protected && (
        <p className="rounded-md bg-warning px-4 py-3 text-sm text-warning-ink">
          <strong className="font-semibold">El rol {role.name} está protegido.</strong> Siempre tiene todos los permisos, no se puede desactivar y siempre hay al menos una persona
          con él. Así el gimnasio nunca se queda sin quien lo administre. Para dárselo a alguien, hazlo desde el acceso de esa persona.
        </p>
      )}

      {/* Keyed by what is stored: a save starts the form over from it, a refusal keeps what was typed. */}
      <Form
        key={role ? `${role.name}:${role.description}:${role.permissions.join()}` : 'nuevo'}
        method="post"
        className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5"
        noValidate
      >
        <input type="hidden" name="intent" value={intent} />
        <fieldset disabled={!writable} className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="name" label="Nombre" required maxLength={100} defaultValue={role?.name} error={refusal?.fields.name} />
            <TextAreaField name="description" label="Para qué sirve (opcional)" maxLength={1000} rows={2} defaultValue={role?.description ?? ''} />
          </div>
          <fieldset disabled={role?.protected} className="contents">
            <Permissions catalog={catalog} role={role} error={refusal?.fields.permissions} />
          </fieldset>
        </fieldset>
        <FormMessage message={refusal?.form} />
        {role && result?.section === 'update' && !result.form && Object.keys(result.fields).length === 0 && (
          <output className="text-sm text-tint-ink">Guardado. Quienes lo tienen ven el cambio en máximo 10 minutos.</output>
        )}
        <div className="flex gap-2">
          <Action type="submit" needs={{ all: ['roles.write'] }} disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : role ? 'Guardar' : 'Crear rol'}
          </Action>
          <Action to="/roles" variant="outline">
            Cancelar
          </Action>
        </div>
      </Form>

      {role && !role.protected && (
        <section aria-labelledby="estado" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 id="estado" className="text-lg">
            {active ? 'Desactivar' : 'Reactivar'}
          </h2>
          <p className="text-sm text-muted-ink">
            {active ? 'Quienes lo tienen dejan de recibir sus permisos. Se puede reactivar.' : 'Quienes lo tienen vuelven a recibir sus permisos.'}
          </p>
          <FormMessage message={result?.section === 'deactivate' || result?.section === 'activate' ? result.form : undefined} />
          <Action type="button" variant={active ? 'destructive' : 'outline'} needs={{ all: ['roles.write'] }} onClick={() => setConfirming(true)}>
            {active ? 'Desactivar rol' : 'Reactivar rol'}
          </Action>
        </section>
      )}

      {role && (
        <ConfirmDialog
          open={confirming}
          title={active ? `¿Desactivar ${role.name}?` : `¿Reactivar ${role.name}?`}
          confirmLabel={active ? 'Desactivar rol' : 'Reactivar rol'}
          destructive={active}
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            void submit({ intent: active ? 'deactivate' : 'activate' }, { method: 'post' })
          }}
        >
          {active
            ? 'Quienes lo tienen pierden los permisos que les da en máximo 10 minutos. El rol no se borra y puedes reactivarlo.'
            : 'Quienes lo tienen vuelven a recibir sus permisos en máximo 10 minutos.'}
        </ConfirmDialog>
      )}
    </>
  )
}
