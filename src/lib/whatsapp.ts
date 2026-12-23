export const whatsappLink = (number: string, gym: string, plan?: string) =>
  `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola, ${gym}. ${plan ? `Me interesa el plan ${plan}.` : 'Quiero más información.'}`)}`
