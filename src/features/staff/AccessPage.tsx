import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { FormMessage, SelectField } from '@/components/fields'
import { RowOperation } from '@/components/FormDialog'
import { Loader, StatusBadge } from '@/components/page'
import { activeRoles, permissionCatalog } from '@/features/roles/api'
import { byArea, permissionLabel } from '@/features/roles/permissionLabels'
import { outcome, text, type Outcome } from '@/lib/forms'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { assignRole, authorization, getEmployee, giveAccess, grantPermission, type Access } from './api'
import { EmployeeHeader } from './EmployeeHeader'

// `/personal/:staffId/acceso` (US7-2, US7-3, FR-052–FR-054): what an employee may do and where each
// permission comes from, their roles and direct permissions, and whether they can sign in yet — only
// as far as Auth reports it. Changes reach a signed-in employee at their next renewal (≤ 10 minutes).

export async function loader({ params }: LoaderFunctionArgs) {
  const id = params.staffId ?? ''
  const mayReadRoles = can({ all: ['roles.read'] }, getSession().claims?.perms ?? [])
  const [employee, auth, catalog, roles] = await Promise.all([getEmployee(id), authorization(id), permissionCatalog(), mayReadRoles ? activeRoles() : undefined])
  return { employee, auth, catalog, roles }
}

const MESSAGES = {
  types: {
    'protected-role': 'El rol Dueño siempre debe tenerlo alguien: dáselo a otra persona antes de quitárselo a esta.',
    'access-already-active': 'Ya creó su contraseña. Si la olvidó, la recupera desde la pantalla de entrada con «¿Olvidaste tu contraseña?».',
    'email-not-staffs': 'Ese correo ya no es el de su ficha. Recarga la página y vuelve a intentarlo.',
    'unknown-permission': 'Ese permiso ya no existe; recarga la página.',
  },
} as const

const NOT_FOUND = 'Auth no encuentra a este empleado activo. Si lo desactivaron, reactívalo primero.'

export async function action({ request, params }: ActionFunctionArgs): Promise<Outcome & { intent?: string }> {
  const form = await request.formData()
  const id = params.staffId ?? ''
  const intent = String(form.get('intent'))
  const result = await outcome(async () => {
    switch (intent) {
      case 'access': {
        const employee = await getEmployee(id)
        // Auth sends the email to the address People holds, and greets them by People's name (contract).
        return giveAccess(id, employee.email ?? '', `${employee.firstName} ${employee.lastName}`)
      }
      case 'addRole':
      case 'removeRole':
        return assignRole(id, text(form, 'roleId'), intent === 'addRole')
      default:
        return grantPermission(id, text(form, 'code'), intent === 'grant')
    }
  }, MESSAGES)
  if ('fields' in result && result.form === 'No encontrado.') return { ...result, form: NOT_FOUND, intent }
  return { ...result, intent }
}

const ACCESS: Record<Access, { tone: 'positive' | 'warning' | 'neutral'; label: string }> = {
  ACTIVE: { tone: 'positive', label: 'Activo' },
  PENDING: { tone: 'warning', label: 'Correo enviado' },
  NONE: { tone: 'neutral', label: 'Sin acceso' },
}

export function Component() {
  const { employee, auth, catalog, roles } = useLoaderData<typeof loader>()
  const result = useActionData<Outcome & { intent?: string }>()
  const busy = useNavigation().state !== 'idle'
  const allowed = useCan()
  const writable = allowed({ all: ['staff_authorization.write'] }) && employee.status === 'ACTIVE'
  const names = new Map(catalog.map((p) => [p.code, p.name]))
  const label = (code: string) => permissionLabel(code, names.get(code)).label
  const refusalFor = (...intents: string[]) => (result && 'fields' in result && intents.includes(result.intent ?? '') ? result.form : undefined)

  const sources = (code: string) => [
    ...auth.fromRoles.filter((r) => r.permissions.includes(code)).map((r) => `Rol ${r.roleName}`),
    ...(auth.direct.includes(code) ? ['Dado directamente'] : []),
  ]
  const effective = byArea(auth.effective.map((code) => ({ code, name: names.get(code) })))
  const held = new Set(auth.fromRoles.map((r) => r.roleId))
  const rolesToAdd = roles?.filter((r) => !held.has(r.roleId)) ?? []
  const grantable = byArea(catalog.filter((p) => !auth.direct.includes(p.code)))
  const access = ACCESS[auth.access]

  return (
    <>
      <EmployeeHeader employee={employee} current="Acceso a Virtue" />

      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <section aria-labelledby="puede" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
          <h2 id="puede" className="text-lg">
            Lo que puede hacer
          </h2>
          <p className="text-sm text-muted-ink">La suma de sus roles y de lo que se le dio directamente. Cada línea dice de dónde viene.</p>
          {effective.length === 0 && <p>Nada todavía: dale un rol o un permiso.</p>}
          {effective.map(({ area, items }) => (
            <div key={area} className="flex flex-col gap-1">
              <h3 className="text-sm font-medium text-muted-ink">{area}</h3>
              <ul className="flex flex-col divide-y divide-line">
                {items.map((p) => (
                  <li key={p.code} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1.5">
                    <span>{p.label}</span>
                    <span className="text-sm text-muted-ink">{sources(p.code).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <div className="flex flex-col gap-5">
          <section aria-labelledby="entrada" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
            <h2 id="entrada" className="flex items-center gap-2 text-lg">
              Entrada a Virtue <StatusBadge tone={access.tone}>{access.label}</StatusBadge>
            </h2>
            <p className="text-sm">
              {employee.status === 'INACTIVE'
                ? 'Está desactivado: no puede entrar a Virtue.'
                : auth.access === 'ACTIVE'
                  ? 'Ya creó su contraseña y puede entrar. Un cambio en sus roles o permisos le llega en máximo 10 minutos.'
                  : auth.access === 'PENDING'
                    ? `Le enviamos el correo a ${employee.email ?? 'su correo'}, pero todavía no ha creado su contraseña. Si no lo encuentra, envíalo de nuevo: el enlace anterior deja de servir.`
                    : employee.email
                      ? `Todavía no puede entrar. Al darle acceso le llega un correo a ${employee.email} para crear su contraseña.`
                      : 'Todavía no puede entrar, y su ficha no tiene correo: sin correo no se le puede enviar el enlace para crear su contraseña.'}
            </p>
            {result?.intent === 'access' && 'ok' in result && <output className="text-sm text-tint-ink">Correo enviado. El enlace vale 72 horas.</output>}
            <FormMessage message={refusalFor('access')} />
            {writable && auth.access !== 'ACTIVE' && employee.email && (
              <Form method="post">
                <input type="hidden" name="intent" value="access" />
                <Action type="submit" variant={auth.access === 'NONE' ? 'default' : 'outline'} disabled={busy}>
                  {busy ? <Loader label="Enviando" tone="button" /> : auth.access === 'NONE' ? 'Dar acceso' : 'Enviar el correo de nuevo'}
                </Action>
              </Form>
            )}
          </section>

          <section aria-labelledby="roles" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
            <h2 id="roles" className="text-lg">
              Roles
            </h2>
            {auth.fromRoles.length === 0 && <p className="text-sm text-muted-ink">Ningún rol.</p>}
            <ul className="flex flex-col divide-y divide-line">
              {auth.fromRoles.map((r) => (
                <li key={r.roleId} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="flex flex-col">
                    <span className="font-medium">{r.roleName}</span>
                    <span className="text-sm text-muted-ink">
                      {r.protected ? 'Todos los permisos' : `${r.permissions.length} ${r.permissions.length === 1 ? 'permiso' : 'permisos'}`}
                    </span>
                  </span>
                  {writable && <RowOperation values={{ intent: 'removeRole', roleId: r.roleId }}>Quitar</RowOperation>}
                </li>
              ))}
            </ul>
            {writable && roles && rolesToAdd.length > 0 && (
              <Form method="post" className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="intent" value="addRole" />
                <SelectField name="roleId" label="Agregar un rol" className="min-w-48" required options={rolesToAdd.map((r) => [r.roleId, r.name] as const)} />
                <Action type="submit" variant="outline" disabled={busy}>
                  Agregar
                </Action>
              </Form>
            )}
            <FormMessage message={refusalFor('addRole')} />
          </section>

          <section aria-labelledby="directo" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
            <h2 id="directo" className="text-lg">
              Dado directamente
            </h2>
            <p className="text-sm text-muted-ink">Para algo puntual que no amerita un rol.</p>
            <ul className="flex flex-col divide-y divide-line">
              {auth.direct.map((code) => (
                <li key={code} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span>{label(code)}</span>
                  {writable && <RowOperation values={{ intent: 'revoke', code }}>Quitar</RowOperation>}
                </li>
              ))}
            </ul>
            {writable && grantable.length > 0 && (
              <Form method="post" className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="intent" value="grant" />
                <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-medium">
                  Dar otro permiso
                  <select name="code" required className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
                    {grantable.map(({ area, items }) => (
                      <optgroup key={area} label={area}>
                        {items.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <Action type="submit" variant="outline" disabled={busy}>
                  Dar
                </Action>
              </Form>
            )}
            <FormMessage message={refusalFor('grant')} />
          </section>
        </div>
      </div>
    </>
  )
}
