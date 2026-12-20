import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { CheckboxField, FormMessage, SelectField, TextField } from '@/components/fields'
import { Loader, PageHeader } from '@/components/page'
import { refusedOr, text, type FormRefusal } from '@/lib/forms'
import { WEEKDAYS, createSeries, mondayOf, type Rule, type Warning } from './api'
import { WRITE_MESSAGES } from './messages'
import { SessionFields, loader } from './SessionForm'
import { Saved } from './Saved'

// `/horario/series/nueva`: a weekly or monthly rule from a first date, with or without a last one.
// Sessions are written about two months ahead and kept that far ahead every day.

export { loader }

type Kind = Rule['kind']

const ORDINALS = [
  ['1', 'primer'],
  ['2', 'segundo'],
  ['3', 'tercer'],
  ['4', 'cuarto'],
  ['-1', 'último'],
] as const

function ruleOf(form: FormData): Rule {
  const interval = Number(text(form, 'interval'))
  const kind = text(form, 'kind') as Kind
  if (kind === 'WEEKLY') return { kind, interval, weekdays: form.getAll('weekdays').map(Number) }
  if (kind === 'MONTHLY_DAY') return { kind, interval, monthDay: Number(text(form, 'monthDay')) }
  return { kind, interval, ordinal: Number(text(form, 'ordinal')), weekday: Number(text(form, 'weekday')) }
}

type Outcome = FormRefusal | { saved: { firstDate: string; generated: number; warnings: Warning[] } }

export async function action({ request }: ActionFunctionArgs): Promise<Outcome | Response> {
  const form = await request.formData()
  const firstDate = text(form, 'firstDate')
  try {
    const saved = await createSeries({
      activityId: text(form, 'activityId'),
      branchId: text(form, 'branchId'),
      rule: ruleOf(form),
      startTime: text(form, 'startTime'),
      endTime: text(form, 'endTime'),
      leaderStaffId: text(form, 'leaderStaffId'),
      capacity: Number(text(form, 'capacity')),
      firstDate,
      lastDate: text(form, 'lastDate') || undefined,
    })
    if (saved.warnings.length === 0) return redirect(`/horario?semana=${firstDate}`)
    return { saved: { firstDate, generated: saved.generated, warnings: saved.warnings } }
  } catch (error) {
    return refusedOr(error, WRITE_MESSAGES)
  }
}

function RuleFields({ refusal }: { refusal?: FormRefusal }) {
  const [kind, setKind] = useState<Kind>('WEEKLY')
  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-medium">Se repite</legend>
      <SelectField
        name="kind"
        label="Cada"
        value={kind}
        onChange={(event) => setKind(event.currentTarget.value as Kind)}
        options={[
          ['WEEKLY', 'Semana, en días elegidos'],
          ['MONTHLY_DAY', 'Mes, en un día del mes'],
          ['MONTHLY_WEEKDAY', 'Mes, en un día de la semana'],
        ]}
      />
      <TextField
        name="interval"
        label={kind === 'WEEKLY' ? 'Cada cuántas semanas' : 'Cada cuántos meses'}
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        required
        defaultValue={1}
        error={refusal?.fields['rule.interval']}
      />
      {kind === 'WEEKLY' && (
        <fieldset className="flex flex-wrap gap-3" aria-describedby={refusal?.fields['rule.weekdays'] ? 'dias-error' : undefined}>
          <legend className="mb-1 text-sm font-medium">Días</legend>
          {WEEKDAYS.map((name, i) => (
            <CheckboxField key={name} id={`dia-${i + 1}`} name="weekdays" value={String(i + 1)} label={name} />
          ))}
          {refusal?.fields['rule.weekdays'] && (
            <p id="dias-error" className="w-full text-sm text-refusal-ink">
              {refusal.fields['rule.weekdays']}
            </p>
          )}
        </fieldset>
      )}
      {kind === 'MONTHLY_DAY' && (
        <TextField
          name="monthDay"
          label="Día del mes"
          hint="Un mes sin ese día no tiene sesión."
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          required
          error={refusal?.fields['rule.monthDay']}
        />
      )}
      {kind === 'MONTHLY_WEEKDAY' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="ordinal" label="El" options={ORDINALS} />
          <SelectField name="weekday" label="Día" options={WEEKDAYS.map((name, i) => [String(i + 1), name] as const)} />
        </div>
      )}
    </fieldset>
  )
}

export function Component() {
  const { today } = useLoaderData<typeof loader>()
  const outcome = useActionData<Outcome>()
  const busy = useNavigation().state !== 'idle'
  const refusal = outcome && 'fields' in outcome ? outcome : undefined
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/horario">Horario</Link> / Nueva serie
      </nav>
      <PageHeader title="Nueva serie" />
      {outcome && 'saved' in outcome ? (
        <Saved title={`Serie creada: ${outcome.saved.generated} sesiones programadas`} week={mondayOf(outcome.saved.firstDate)} warnings={outcome.saved.warnings} />
      ) : (
        <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
          <SessionFields refusal={refusal} withDate={false} today={today} />
          <RuleFields refusal={refusal} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="firstDate" label="Desde" type="date" required defaultValue={today} error={refusal?.fields.firstDate} />
            <TextField name="lastDate" label="Hasta (opcional)" type="date" error={refusal?.fields.lastDate} />
          </div>
          <FormMessage message={refusal?.form} />
          <div>
            <Action type="submit" needs={{ all: ['sessions.write'] }} disabled={busy}>
              {busy ? <Loader label="Guardando" tone="button" /> : 'Crear serie'}
            </Action>
          </div>
        </Form>
      )}
    </>
  )
}
