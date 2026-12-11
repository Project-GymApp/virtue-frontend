import { useEffect, useRef } from 'react'
import { Form, useActionData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { cn, initials } from '@/lib/utils'
import { getSession, start, useSession, type Tokens } from '@/session/session'
import { useShellData, useWorkingBranch, workingBranch } from '@/shell/gymContext'

type Result = { changed: true } | FormRefusal

/** Auth's own-password change: a fresh pair here, every other device signed out (FR-007, US1-8). */
export async function action({ request }: ActionFunctionArgs): Promise<Result> {
  const form = await request.formData()
  // Auth wants the email of the signed-in person; it is only in memory, so after a reload it is asked.
  const email = getSession().email ?? String(form.get('email') ?? '').trim()
  try {
    const { data } = await api<Tokens>('auth', '/auth/secret/change', {
      renew: false,
      body: { currentSecret: String(form.get('currentSecret') ?? ''), newSecret: String(form.get('newSecret') ?? ''), email },
    })
    start(data, email)
    return { changed: true }
  } catch (error) {
    if (error instanceof Refusal && error.status === 401) {
      const message = getSession().email ? 'La contraseña actual no coincide.' : 'El correo o la contraseña actual no coinciden.'
      return { fields: { currentSecret: message } }
    }
    if (error instanceof Refusal && error.status === 422) return { fields: { newSecret: 'Usa entre 12 y 128 caracteres.' } }
    return refusedOr(error)
  }
}

const card = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-6'

function WorkingBranch() {
  const { branches } = useShellData()
  const chosen = useWorkingBranch()
  if (branches.length === 0) return null
  return (
    <section className={card} aria-labelledby="sede-titulo">
      <h2 id="sede-titulo" className="text-lg">
        Sede de trabajo
      </h2>
      {branches.length === 1 ? (
        <p className="text-muted-ink">
          Trabajas en <strong className="text-ink">Sede {branches[0]?.name}</strong>. Es la única sede abierta, así que no hay nada que
          elegir.
        </p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Sede de trabajo</legend>
            {branches.map((branch) => (
              <label
                key={branch.branchId}
                className={cn(
                  'flex min-h-control cursor-pointer items-center gap-3 rounded-md border px-3',
                  chosen === branch.branchId ? 'border-pine bg-tint' : 'border-line',
                )}
              >
                <input
                  type="radio"
                  name="sede"
                  value={branch.branchId}
                  checked={chosen === branch.branchId}
                  onChange={() => workingBranch.set(branch.branchId)}
                  className="size-4 accent-pine"
                />
                {branch.name}
              </label>
            ))}
          </fieldset>
          <p className="text-sm text-muted-ink">Las ventas que registres quedan en esta sede. También se cambia desde el menú.</p>
        </>
      )}
    </section>
  )
}

/** `/cuenta` (T038): who is signed in, the working branch, and the own-password change. */
export function Component() {
  const session = useSession()
  const result = useActionData<Result>()
  const busy = useNavigation().state === 'submitting'
  const form = useRef<HTMLFormElement>(null)
  const refusal = result && 'fields' in result ? result : undefined

  useEffect(() => {
    if (result && 'changed' in result) form.current?.reset()
  }, [result])

  return (
    <>
      <PageHeader title="Tu cuenta" description="Solo tú ves esta página." />
      {result && 'changed' in result && (
        <output className="block rounded-xl bg-tint px-5 py-4 text-tint-ink">
          <p className="font-semibold">Contraseña cambiada.</p>
          <p className="text-sm">Sigues dentro en este equipo. En los demás donde tenías Virtue abierto se cerrará la sesión.</p>
        </output>
      )}
      <div className="grid max-w-3xl gap-6">
        <section className={card} aria-label="Tus datos">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-mint font-semibold text-[#0e2f26]">
              {session.email ? initials(session.email) : '·'}
            </span>
            <p className="font-semibold">{session.email ?? 'Tu sesión en este equipo'}</p>
          </div>
          <p className="text-sm text-muted-ink">Para cambiar tus datos o lo que puedes hacer, habla con quien administra el gimnasio.</p>
        </section>

        <WorkingBranch />

        <section className={card} aria-labelledby="clave-titulo">
          <div>
            <h2 id="clave-titulo" className="text-lg">
              Cambiar contraseña
            </h2>
            <p className="text-sm text-muted-ink">Se cerrará tu sesión en los otros equipos.</p>
          </div>
          <Form ref={form} method="post" className="flex flex-col gap-4">
            {!session.email && <TextField name="email" label="Tu correo" type="email" required autoComplete="username" />}
            <PasswordField
              name="currentSecret"
              label="Contraseña actual"
              required
              autoComplete="current-password"
              error={refusal?.fields.currentSecret}
            />
            <PasswordField
              name="newSecret"
              label="Contraseña nueva"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              hint="12 caracteres o más."
              error={refusal?.fields.newSecret}
            />
            <FormMessage message={refusal?.form} />
            <Button type="submit" className="self-start" disabled={busy}>
              {busy ? <Loader label="Cambiando" tone="button" /> : 'Cambiar contraseña'}
            </Button>
          </Form>
        </section>
      </div>
    </>
  )
}
