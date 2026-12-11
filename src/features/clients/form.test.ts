import { describe, expect, it } from 'vitest'
import type { Client, PersonField } from './api'
import { changedBody, changedSince, flat, formValues, snapshot } from './form'

const fields = [{ name: 'blood_type', label: 'Tipo de sangre' }] as PersonField[]
const client = {
  documentType: 'CC',
  documentNumber: '1032',
  firstName: 'María',
  lastName: 'Gómez',
  phone: '300',
  email: null,
  mainBranchId: 'b1',
  customFields: { blood_type: 'O+' },
} as unknown as Client

function form(changes: Record<string, string>) {
  const data = new FormData()
  for (const [name, value] of Object.entries({ ...flat(snapshot(client, fields)), ...changes })) data.set(name, value)
  return formValues(data, fields)
}

describe('client edit', () => {
  it('sends only what the person changed', () => {
    expect(changedBody(form({ phone: '311', 'campo.blood_type': 'A+' }), client)).toEqual({ phone: '311', customFields: { blood_type: 'A+' } })
    expect(changedBody(form({}), client)).toEqual({})
  })

  it('finds what someone else saved since the form was loaded', () => {
    const loaded = flat(snapshot(client, fields))
    const stored = flat(snapshot({ ...client, phone: '310', customFields: { blood_type: 'O+' } }, fields))
    expect(changedSince(loaded, stored)).toEqual({ phone: '310' })
    expect(changedSince(loaded, loaded)).toEqual({})
  })
})
