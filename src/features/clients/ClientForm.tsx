import type { ReactNode } from 'react'
import { Form, Link, useNavigation } from 'react-router'
import { FormMessage, SelectField, TextAreaField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { FormRefusal } from '@/lib/forms'
import { useShellData } from '@/shell/gymContext'
import { DOCUMENT_TYPES } from '@/lib/documents'
import { GENDERS, type Client, type PersonField } from './api'
import { CLIENT_FORM, LABELS } from './form'
import { PersonFields } from './PersonFields'

interface Props {
  fields: PersonField[]
  client?: Client
  /** The new client's main branch to start with: the working branch. */
  defaultBranch?: string | null
  refusal?: FormRefusal
  /** Beside the document number: the client already registered with it. */
  documentNote?: ReactNode
  submitLabel: string
  cancelTo: string
  /** Under the form's sections, before its buttons: deactivate, for one. */
  footer?: ReactNode
  /** Hidden inputs the action needs: what the form was loaded with, for one. */
  hidden?: ReactNode
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden="true">
        <h2 className="text-lg">{title}</h2>
        {description && <p className="text-sm text-muted-ink">{description}</p>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">{children}</div>
    </fieldset>
  )
}

const required = (name: keyof typeof LABELS) => `${LABELS[name]} (obligatorio)`

/** Register and edit share one form: the client's own data, their main branch and the gym's fields. */
export function ClientForm({ fields, client, defaultBranch, refusal, documentNote, submitLabel, cancelTo, footer, hidden }: Props) {
  const { gym, branches } = useShellData()
  const busy = useNavigation().state === 'submitting'
  const error = (name: string) => refusal?.fields[name]
  const text = (name: keyof typeof LABELS) => ({ name, label: LABELS[name], defaultValue: (client?.[name] as string | null) ?? '', error: error(name) })

  return (
    <Form id={CLIENT_FORM} method="post" className="flex flex-col gap-5">
      <input type="hidden" name="intent" value="save" />
      {hidden}
      <Section title="Identificación">
        <SelectField {...text('documentType')} label={required('documentType')} required options={DOCUMENT_TYPES} defaultValue={client?.documentType ?? 'CC'} />
        <div className="flex flex-col gap-1.5">
          <TextField {...text('documentNumber')} label={required('documentNumber')} required autoComplete="off" />
          {documentNote}
        </div>
        <TextField {...text('firstName')} label={required('firstName')} required autoComplete="off" />
        <TextField {...text('lastName')} label={required('lastName')} required autoComplete="off" />
        <TextField {...text('birthDate')} type="date" />
        <SelectField {...text('gender')} options={[['', 'Sin especificar'], ...GENDERS]} />
      </Section>

      <Section title="Contacto">
        <TextField {...text('email')} type="email" autoComplete="off" />
        <TextField {...text('phone')} type="tel" autoComplete="off" />
        <TextField {...text('address')} autoComplete="off" />
        <TextField {...text('city')} autoComplete="off" />
      </Section>

      <Section title="En el gimnasio">
        {branches.length > 0 && (
          <SelectField
            name="mainBranchId"
            label="Sede principal"
            hint="Puede entrenar en otras sedes según su membresía."
            defaultValue={client ? (client.mainBranchId ?? '') : (defaultBranch ?? '')}
            error={error('mainBranchId')}
            options={[['', 'Sin sede principal'], ...branches.map((branch) => [branch.branchId, branch.name] as const)]}
          />
        )}
        <TextField {...text('emergencyContactName')} autoComplete="off" />
        <TextField {...text('emergencyContactPhone')} type="tel" autoComplete="off" />
        <div className="md:col-span-2">
          <TextAreaField {...text('notes')} />
        </div>
      </Section>

      {fields.length > 0 && (
        <Section title={`Campos de ${gym.name}`} description="Los define el gimnasio en Ajustes. Aparecen en el orden que eligió.">
          <PersonFields fields={fields} values={client?.customFields} errors={refusal?.fields} editing={!!client} />
        </Section>
      )}

      {footer}
      <FormMessage message={refusal?.form} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" asChild>
          <Link to={cancelTo}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : submitLabel}
        </Button>
      </div>
    </Form>
  )
}
