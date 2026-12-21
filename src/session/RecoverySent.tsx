import { Link } from 'react-router'
import { AuthHeading } from '@/components/AuthLayout'

/** The one confirmation of a recovery request, whether or not the email belongs to anyone. */
export function RecoverySent({ email, slug }: { email: string; slug: string }) {
  return (
    <>
      <AuthHeading title="Revisa tu correo">
        Si {email} entra a <strong className="font-semibold text-ink">{slug}</strong>, en unos minutos le llega el enlace. Sirve
        una sola vez.
      </AuthHeading>
      <p className="text-sm text-muted-ink">
        ¿No llega? Mira en correo no deseado o pide otro en unos minutos. Si sigue sin llegar, quien administra el gimnasio puede enviarte
        el acceso de nuevo.
      </p>
      <Link to={`/g/${slug}`}>Volver a entrar</Link>
    </>
  )
}
