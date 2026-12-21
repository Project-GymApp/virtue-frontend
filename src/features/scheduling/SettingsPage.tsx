import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { FormMessage, TextField } from '@/components/fields'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { outcome, text } from '@/lib/forms'
import { SchedulingTabs } from './SchedulingTabs'
import { saveSchedulingSettings, schedulingSettings } from './api'

// `/horario/ajustes`: how many days ahead clients may book.

export async function loader() {
  const { data, etag } = await schedulingSettings()
  return { days: data.bookingHorizonDays, etag: etag ?? '' }
}

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  return outcome(() => saveSchedulingSettings(Number(text(form, 'bookingHorizonDays')), text(form, 'version')), {
    fields: { bookingHorizonDays: 'Escribe un número de días de 1 a 60.' },
  })
}

export function Component() {
  const { days, etag } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const refusal = result && 'fields' in result ? result : undefined
  return (
    <>
      <PageHeader title="Horario" />
      <SchedulingTabs />
      <Form key={refusal?.reloadedAt} method="post" className="flex max-w-xl flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
        <input type="hidden" name="version" value={etag} />
        <TextField
          name="bookingHorizonDays"
          label="Días de anticipación para reservar"
          type="number"
          inputMode="numeric"
          min={1}
          max={60}
          step={1}
          required
          hint="De 1 a 60. Los cupos ya reservados se conservan."
          defaultValue={days}
          error={refusal?.fields.bookingHorizonDays}
        />
        <FormMessage message={refusal?.form} />
        <div className="flex items-center gap-3">
          <Button disabled={busy}>Guardar</Button>
          {result && 'ok' in result && !busy && <output className="text-sm text-tint-ink">Guardado.</output>}
        </div>
      </Form>
    </>
  )
}
