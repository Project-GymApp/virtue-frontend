import { describe, expect, it } from 'vitest'
import { parseProblem } from './problem'
import { formRefusal } from './forms'

describe('parseProblem', () => {
  it('reads a problem with field errors in either shape', () => {
    const refusal = parseProblem(422, {
      type: 'https://virtue.app/errors/validation-failed',
      title: 'Validation failed',
      status: 422,
      correlationId: '01JQ8Z',
      errors: [{ field: 'email' }, 'name: must not be blank', 42],
    })
    expect(refusal.type).toBe('validation-failed')
    expect(refusal.correlationId).toBe('01JQ8Z')
    expect(refusal.errors).toEqual([{ field: 'email', message: undefined }, { field: 'name', message: 'must not be blank' }])
  })

  it('reads a problem without errors', () => {
    const refusal = parseProblem(409, { type: 'https://virtue.app/errors/plan-archived', title: 'Plan is archived' })
    expect(refusal.type).toBe('plan-archived')
    expect(refusal.errors).toEqual([])
  })

  it('reads a bare list of field names as fields', () => {
    expect(parseProblem(400, { fields: ['basePrice'] }).errors).toEqual([{ field: 'basePrice' }])
  })

  it('keeps only the status of a body that is not a problem', () => {
    const refusal = parseProblem(401, null)
    expect(refusal.status).toBe(401)
    expect(refusal.type).toBeUndefined()
  })
})

describe('formRefusal', () => {
  it('puts named fields beside the field and nothing above the form', () => {
    const result = formRefusal(parseProblem(422, { errors: [{ field: 'email' }] }), { fields: { email: 'Correo no válido.' } })
    expect(result).toEqual({ fields: { email: 'Correo no válido.' }, form: undefined })
  })

  it('puts a rule the service names by type beside the field it concerns', () => {
    const result = formRefusal(parseProblem(409, { type: '/x/name-taken' }), { rules: { 'name-taken': ['name', 'Ya existe.'] } })
    expect(result).toEqual({ fields: { name: 'Ya existe.' } })
  })

  it('names a refusal by type, then by status, else as unexpected with its reference', () => {
    expect(formRefusal(parseProblem(409, { type: '/x/plan-archived' }), { types: { 'plan-archived': 'Plan archivado.' } }).form).toBe('Plan archivado.')
    expect(formRefusal(parseProblem(403, {})).form).toBe('No tienes permiso para esta acción.')
    expect(formRefusal(parseProblem(500, { correlationId: 'abc' })).form).toBe('Algo salió mal. Referencia: abc')
  })
})
