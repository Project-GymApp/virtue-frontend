import { PublishedText } from './PublishedText'
import { TERMS } from './texts'

/** `/terminos`. A draft: the owner replaces it with the approved text and raises its version. */
export function TermsPage() {
  return (
    <PublishedText title="Términos del servicio" text={TERMS}>
      <h2>1. Quién presta el servicio</h2>
      <p>Virtue es un servicio en línea para administrar gimnasios. Lo presta [nombre o razón social], identificación [NIT o documento], con domicilio en [ciudad, Colombia].</p>

      <h2>2. Qué aceptas</h2>
      <p>Al registrar un gimnasio aceptas estos términos en nombre propio o del gimnasio, y declaras que puedes hacerlo. Guardamos la versión que aceptaste y cuándo.</p>

      <h2>3. Tu cuenta</h2>
      <ul>
        <li>Quien registra el gimnasio queda con todos los permisos y decide quién más entra y qué puede hacer.</li>
        <li>Cada persona usa su propia cuenta. Las contraseñas no se comparten.</li>
        <li>Los datos del registro deben ser verdaderos y estar al día.</li>
      </ul>

      <h2>4. Planes y precios</h2>
      <p>Cada plan tiene un precio al mes y uno al año, publicados en el sitio. Por ahora no se cobra ninguno. Las condiciones del cobro se publicarán en una nueva versión de estos términos antes de que empiece.</p>

      <h2>5. Los datos de tu gimnasio</h2>
      <p>
        La información que tu equipo guarda en Virtue es de tu gimnasio. Tú respondes por tener permiso para tratar los datos de tus clientes y de tu equipo; Virtue los trata por encargo tuyo y
        solo para prestar el servicio, como explica la <a href="/datos-personales">política de datos personales</a>.
      </p>

      <h2>6. Uso permitido</h2>
      <p>No puedes usar Virtue para algo ilegal, intentar entrar a la información de otro gimnasio ni afectar el funcionamiento del servicio.</p>

      <h2>7. Suspensión y cancelación</h2>
      <p>
        Puedes cancelar la suscripción cuando quieras desde los ajustes de tu gimnasio. Podemos suspender un gimnasio que incumpla estos términos; mientras está suspendido nadie entra, y su
        información no se borra por eso. El plazo para conservarla después de cancelar es de [plazo por definir].
      </p>

      <h2>8. Disponibilidad y responsabilidad</h2>
      <p>Trabajamos para que Virtue esté disponible, pero puede haber interrupciones. [Límites de responsabilidad por definir].</p>

      <h2>9. Cambios</h2>
      <p>Si cambiamos estos términos publicaremos aquí la nueva versión con su fecha.</p>

      <h2>10. Ley aplicable</h2>
      <p>Estos términos se rigen por las leyes de la República de Colombia.</p>
    </PublishedText>
  )
}
