export const CLIENT_PRIVACY_VERSION = '2026-12'

export const clientPrivacy = (gym: string): { title: string; text: string }[] => [
  {
    title: 'Quién responde por tus datos',
    text: `${gym} es responsable de tus datos. Virtue los guarda y los trata por encargo suyo, para que el gimnasio pueda usar el sistema.`,
  },
  {
    title: 'Para qué se usan',
    text: `Para crear tu ficha de cliente y tu acceso, venderte y cobrarte los planes, darte los recibos, reservar tus clases y avisarte de lo que tenga que ver con tu membresía. El documento y la fecha de nacimiento, para identificarte y confirmar que eres mayor de edad. No se usan para publicidad de otros ni se venden.`,
  },
  {
    title: 'Por cuánto tiempo',
    text: `Si no confirmas desde tu correo en 24 horas, lo que escribiste se borra. Si confirmas, ${gym} conserva tus datos mientras seas cliente y, después, el tiempo que exija la ley.`,
  },
  {
    title: 'Tus derechos',
    text: `La Ley 1581 de 2012 te permite conocer, actualizar, corregir y pedir que se borren tus datos, pedir prueba de esta autorización y retirarla. Pídelo a ${gym}. Si no te responden, puedes acudir a la Superintendencia de Industria y Comercio.`,
  },
]
