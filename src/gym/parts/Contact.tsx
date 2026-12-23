import { PhoneIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { whatsappLink } from '@/lib/whatsapp'

export function Contact({ gym, plan }: { gym: { name: string; whatsapp: string | null; phone: string | null }; plan?: string }) {
  if (gym.whatsapp) {
    return (
      <Button asChild variant="outline">
        <a href={whatsappLink(gym.whatsapp, gym.name, plan)} target="_blank" rel="noreferrer" className="text-ink no-underline">
          <WhatsappLogoIcon aria-hidden="true" />
          Escribir por WhatsApp
          {plan && <span className="sr-only"> sobre el plan {plan}</span>}
        </a>
      </Button>
    )
  }
  if (gym.phone) {
    return (
      <Button asChild variant="outline">
        <a href={`tel:${gym.phone.replace(/[^+\d]/g, '')}`} className="text-ink no-underline">
          <PhoneIcon aria-hidden="true" />
          Llamar al {gym.phone}
        </a>
      </Button>
    )
  }
  return null
}
