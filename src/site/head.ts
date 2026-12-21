import type { SitePath } from './pages'

/** What a search engine and a shared link show of each page (FR-006). */
export const HEAD: Record<SitePath, { title: string; description: string }> = {
  '/': {
    title: 'Virtue: el sistema para llevar tu gimnasio',
    description: 'Clientes, membresías, cobros, horario de clases y reportes de tu gimnasio en un solo lugar. Tus clientes ven lo suyo desde el celular.',
  },
  '/registro': {
    title: 'Registra tu gimnasio en Virtue',
    description: 'Elige un plan, escribe los datos de tu gimnasio y confirma desde tu correo. Por ahora no se cobra.',
  },
  '/terminos': { title: 'Términos del servicio de Virtue', description: 'Las condiciones para usar Virtue en tu gimnasio.' },
  '/datos-personales': {
    title: 'Tratamiento de datos personales en Virtue',
    description: 'Qué datos guarda Virtue, para qué, por cuánto tiempo y cómo ejercer tus derechos.',
  },
}
