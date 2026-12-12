import { describe, expect, it } from 'vitest'
import catalog from './catalog.fixture.json'
import { byArea, permissionLabel } from './permissionLabels'

describe('permission labels', () => {
  it.each(catalog.items.map((p) => p.code))('%s has a Spanish label and an area', (code) => {
    expect(permissionLabel(code).area).not.toBe('Otros')
  })

  it('keeps an unknown code under "Otros" with the catalog name', () => {
    expect(permissionLabel('gadgets.read', 'View gadgets')).toEqual({ area: 'Otros', label: 'View gadgets' })
  })

  it('groups in the screen order', () => {
    const groups = byArea([{ code: 'roles.read' }, { code: 'clients.create' }, { code: 'clients.read' }, { code: 'x.y' }])
    expect(groups.map((g) => g.area)).toEqual(['Clientes', 'Roles y acceso', 'Otros'])
    expect(groups[0].items.map((i) => i.code)).toEqual(['clients.read', 'clients.create'])
  })
})
