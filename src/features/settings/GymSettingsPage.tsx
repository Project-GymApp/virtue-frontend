import { useFetcher, useLoaderData, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { FormMessage, TextField } from '@/components/fields'
import { Loader, PageHeader, Unavailable } from '@/components/page'
import { optional, outcome, refusedOr, text, type Outcome } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { initials } from '@/lib/utils'
import { can } from '@/session/can'
import { getSession } from '@/session/session'
import { forgetGymContext } from '@/shell/gymContext'
import { configuration, tenant, updateConfiguration, updateTenant, type Configuration, type Tenant } from './api'

// `/ajustes/gimnasio` (FR-040): the gym's identity and its operating configuration, two sections
// saved apart, each shown to whoever may read it. The logo shows as the gym's initials until file
// storage exists (Clarification Q4).

const TIMEZONES = Intl.supportedValuesOf('timeZone')

/** A section the session may not read is `undefined`; one whose service did not answer is `null`. */
async function section<T>(perm: string, read: () => Promise<T>): Promise<T | null | undefined> {
  if (!can({ all: [perm] }, getSession().claims?.perms ?? [])) return undefined
  return read().catch((error: unknown) => {
    if (error instanceof Refusal) return null
    throw error
  })
}

export async function loader() {
  const [profile, config] = await Promise.all([section('tenant.read', tenant), section('configuration.read', configuration)])
  return { profile, config }
}

const CONFIG_FIELDS = { enrollmentFee: 'Escribe un valor de cero o más.', currency: 'Escribe un código de moneda de 3 letras, como COP.', timezone: 'Elige una zona horaria de la lista.' }

async function saveConfiguration(form: FormData): Promise<Outcome> {
  try {
    await updateConfiguration({ currency: text(form, 'currency').toUpperCase(), timezone: text(form, 'timezone'), enrollmentFee: Number(text(form, 'enrollmentFee')) })
    return { ok: true }
  } catch (error) {
    // Organization names an unknown currency or timezone only in its (English) detail.
    if (error instanceof Refusal && error.type === 'rule-violated') {
      const field = /currency/i.test(error.detail ?? '') ? 'currency' : 'timezone'
      return { fields: { [field]: CONFIG_FIELDS[field] } }
    }
    return refusedOr(error, { fields: CONFIG_FIELDS })
  }
}

export async function action({ request }: ActionFunctionArgs): Promise<Outcome> {
  const form = await request.formData()
  const result =
    form.get('intent') === 'tenant'
      ? await outcome(() => updateTenant({ name: text(form, 'name'), email: optional(form, 'email'), phone: optional(form, 'phone') }), {
          fields: { name: 'Escribe el nombre del gimnasio.', email: 'Escribe un correo válido.', phone: 'Revisa el teléfono.' },
        })
      : await saveConfiguration(form)
  if ('ok' in result) forgetGymContext() // the shell shows the new name, currency and timezone
  return result
}

function useSection() {
  const fetcher = useFetcher<Outcome>()
  const refusal = fetcher.data && !('ok' in fetcher.data) ? fetcher.data : undefined
  return { fetcher, refusal, busy: fetcher.state !== 'idle', saved: fetcher.state === 'idle' && fetcher.data !== undefined && 'ok' in fetcher.data }
}

function Saved({ shown }: { shown: boolean }) {
  return shown ? <output className="text-sm text-tint-ink">Guardado.</output> : null
}

function ProfileSection({ profile }: { profile: Tenant }) {
  const { fetcher, refusal, busy, saved } = useSection()
  const editable = can({ all: ['tenant.update'] }, getSession().claims?.perms ?? [])
  return (
    <section aria-labelledby="perfil" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <h2 id="perfil" className="text-lg">
        Perfil
      </h2>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-12 flex-none items-center justify-center rounded-xl bg-pine text-lg font-bold text-white">
          {initials(profile.name)}
        </span>
        <p className="text-sm text-muted-ink">El logo se muestra con las iniciales del gimnasio. Subir una imagen llegará más adelante.</p>
      </div>
      <fetcher.Form method="post" className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="intent" value="tenant" />
        <fieldset disabled={!editable} className="flex flex-col gap-4">
          <TextField name="name" label="Nombre" required maxLength={200} defaultValue={profile.name} error={refusal?.fields.name} />
          <TextField name="email" label="Correo (opcional)" type="email" defaultValue={profile.email ?? ''} error={refusal?.fields.email} />
          <TextField name="phone" label="Teléfono (opcional)" type="tel" defaultValue={profile.phone ?? ''} error={refusal?.fields.phone} />
        </fieldset>
        <FormMessage message={refusal?.form} />
        <div className="flex items-center gap-3">
          <Action type="submit" needs={{ all: ['tenant.update'] }} disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar perfil'}
          </Action>
          <Saved shown={saved} />
        </div>
      </fetcher.Form>
    </section>
  )
}

function ConfigurationSection({ config }: { config: Configuration }) {
  const { fetcher, refusal, busy, saved } = useSection()
  const editable = can({ all: ['configuration.update'] }, getSession().claims?.perms ?? [])
  return (
    <section aria-labelledby="configuracion" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <h2 id="configuracion" className="text-lg">
        Configuración
      </h2>
      <fetcher.Form method="post" className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="intent" value="configuration" />
        <fieldset disabled={!editable} className="flex flex-col gap-4">
          <TextField
            name="currency"
            label="Moneda"
            required
            maxLength={3}
            autoCapitalize="characters"
            hint="Código de 3 letras, como COP. Cambiarla no convierte los precios ya creados."
            defaultValue={config.currency}
            error={refusal?.fields.currency}
          />
          <TextField
            name="timezone"
            label="Zona horaria"
            required
            list="zonas-horarias"
            hint="Las fechas y horas se muestran en esta zona."
            defaultValue={config.timezone}
            error={refusal?.fields.timezone}
          />
          <datalist id="zonas-horarias">
            {TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </datalist>
          <TextField
            name="enrollmentFee"
            label="Cuota de inscripción"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            required
            hint="Se cobra una vez, al inscribir a un cliente."
            defaultValue={config.enrollmentFee}
            error={refusal?.fields.enrollmentFee}
          />
        </fieldset>
        <FormMessage message={refusal?.form} />
        <div className="flex items-center gap-3">
          <Action type="submit" needs={{ all: ['configuration.update'] }} disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar configuración'}
          </Action>
          <Saved shown={saved} />
        </div>
      </fetcher.Form>
    </section>
  )
}

export function Component() {
  const { profile, config } = useLoaderData<typeof loader>()
  return (
    <>
      <PageHeader title="Gimnasio" />
      {profile === null && <Unavailable what="El perfil" detail="El servicio de organización no responde. Intenta de nuevo en un momento." />}
      {profile && <ProfileSection profile={profile} />}
      {config === null && <Unavailable what="La configuración" detail="El servicio de organización no responde. Intenta de nuevo en un momento." />}
      {config && <ConfigurationSection config={config} />}
    </>
  )
}
