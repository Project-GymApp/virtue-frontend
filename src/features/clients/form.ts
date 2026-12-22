import type { FormRefusal } from '@/lib/forms'
import type { Client, ClientData, PersonField } from './api'

export const CLIENT_FORM = 'ficha-cliente'

const OWN_FIELDS = [
  'documentType',
  'documentNumber',
  'firstName',
  'lastName',
  'birthDate',
  'gender',
  'email',
  'phone',
  'address',
  'city',
  'emergencyContactName',
  'emergencyContactPhone',
  'notes',
] as const

export const LABELS: Record<(typeof OWN_FIELDS)[number], string> = {
  documentType: 'Tipo de documento',
  documentNumber: 'Número de documento',
  firstName: 'Nombres',
  lastName: 'Apellidos',
  birthDate: 'Fecha de nacimiento',
  gender: 'Género',
  email: 'Correo',
  phone: 'Teléfono',
  address: 'Dirección',
  city: 'Ciudad',
  emergencyContactName: 'Contacto de emergencia',
  emergencyContactPhone: 'Teléfono de emergencia',
  notes: 'Observaciones',
}

export function formValues(form: FormData, fields: PersonField[]) {
  const text = (name: string) => String(form.get(name) ?? '').trim()
  const own = Object.fromEntries(OWN_FIELDS.map((name) => [name, text(name)])) as Record<(typeof OWN_FIELDS)[number], string>
  const custom = Object.fromEntries(
    fields.filter((field) => form.has(`campo.${field.name}`)).map((field) => [field.name, text(`campo.${field.name}`)]),
  )
  return { own, custom, mainBranchId: text('mainBranchId') }
}

export type FormValues = ReturnType<typeof formValues>

export function snapshot(client: Client, fields: PersonField[]): FormValues {
  const own = Object.fromEntries(OWN_FIELDS.map((name) => [name, client[name] ?? ''])) as FormValues['own']
  const custom = Object.fromEntries(fields.map((field) => [field.name, client.customFields?.[field.name] ?? '']))
  return { own, custom, mainBranchId: client.mainBranchId ?? '' }
}

export function flat(values: FormValues): Record<string, string> {
  return {
    ...values.own,
    ...Object.fromEntries(Object.entries(values.custom).map(([name, value]) => [`campo.${name}`, value])),
    mainBranchId: values.mainBranchId,
  }
}

export function unflat(values: Record<string, string>): ClientData {
  const customFields: Record<string, string> = {}
  const own: Record<string, string> = {}
  for (const [name, value] of Object.entries(values)) {
    if (name.startsWith('campo.')) customFields[name.slice('campo.'.length)] = value
    else own[name] = value
  }
  return { ...own, customFields } as unknown as ClientData
}

export function changedSince(loaded: Record<string, string>, stored: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(stored).filter(([name, value]) => name in loaded && loaded[name] !== value))
}

export function newClientBody(values: ReturnType<typeof formValues>) {
  const own = Object.fromEntries(Object.entries(values.own).filter(([, value]) => value !== ''))
  const customFields = Object.fromEntries(Object.entries(values.custom).filter(([, value]) => value !== ''))
  return { ...own, customFields, ...(values.mainBranchId ? { mainBranchId: values.mainBranchId } : {}) }
}

export function changedBody(values: ReturnType<typeof formValues>, before: ClientData) {
  const changes: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(values.own)) {
    if (value !== (before[name as keyof ClientData] ?? '')) changes[name] = value
  }
  const customFields = Object.fromEntries(Object.entries(values.custom).filter(([name, value]) => value !== (before.customFields?.[name] ?? '')))
  if (Object.keys(customFields).length > 0) changes.customFields = customFields
  return changes
}

export function fieldRefusal(detail: string | undefined, fields: PersonField[]): FormRefusal | undefined {
  if (!detail) return undefined
  const named = fields.filter((field) => detail.includes(field.label))
  if (named.length === 0) return undefined
  const message = /required/i.test(detail) ? 'Este dato es obligatorio.' : /number/i.test(detail) ? 'Escribe un número.' : /date/i.test(detail) ? 'Escribe una fecha.' : 'Revisa este dato.'
  return { fields: Object.fromEntries(named.map((field) => [`campo.${field.name}`, message])) }
}
