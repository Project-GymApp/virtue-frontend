import { describe, expect, it } from 'vitest'
import { whatsappLink } from './whatsapp'

const read = (link: string) => {
  const url = new URL(link)
  return { to: url.origin + url.pathname, text: url.searchParams.get('text'), other: [...url.searchParams.keys()].filter((name) => name !== 'text') }
}

describe("the conversation with the gym in the person's own WhatsApp", () => {
  it('goes to the number without its plus sign and names the gym', () => {
    expect(read(whatsappLink('+573001234567', 'Fuerza Gym'))).toEqual({
      to: 'https://wa.me/573001234567',
      text: 'Hola, Fuerza Gym. Quiero más información.',
      other: [],
    })
  })

  it('names the plan being looked at', () => {
    expect(read(whatsappLink('+573001234567', 'Fuerza Gym', 'Mensual')).text).toBe('Hola, Fuerza Gym. Me interesa el plan Mensual.')
  })

  it('keeps accents, & and # inside the message', () => {
    const link = whatsappLink('+573001234567', 'Músculo & Más', 'Día #1 + sauna')
    expect(link).not.toMatch(/[#+ ]|&/)
    expect(read(link).text).toBe('Hola, Músculo & Más. Me interesa el plan Día #1 + sauna.')
  })
})
