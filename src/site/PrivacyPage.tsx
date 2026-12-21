import { CONTACT_EMAIL } from './contact'
import { PublishedText } from './PublishedText'
import { PRIVACY } from './texts'

/** `/datos-personales`: the policy Law 1581 of 2012 asks for. A draft: the owner replaces it with the approved text and raises its version. */
export function PrivacyPage() {
  return (
    <PublishedText title="Tratamiento de datos personales" text={PRIVACY}>
      <h2>1. Quién responde por tus datos</h2>
      <p>
        El responsable del tratamiento es [nombre o razón social], identificación [NIT o documento], domicilio en [dirección y ciudad, Colombia], teléfono [teléfono]. Correo para todo lo
        relacionado con tus datos: {CONTACT_EMAIL || '[correo de contacto]'}.
      </p>
      <p>
        Esta política cubre los datos de quien registra un gimnasio en Virtue. Los datos de los clientes y del equipo de cada gimnasio son responsabilidad de ese gimnasio, y Virtue los trata por
        encargo suyo.
      </p>

      <h2>2. Qué datos pedimos al registrar un gimnasio</h2>
      <ul>
        <li>Nombre, apellido y correo de quien lo registra.</li>
        <li>Tipo y número de su documento de identidad.</li>
        <li>Nombre del gimnasio, su código corto, su moneda y su zona horaria.</li>
      </ul>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>El correo, para confirmar que eres tú, enviarte los enlaces de acceso y los avisos del servicio.</li>
        <li>El documento, para crear tu ficha como la primera persona del equipo del gimnasio. En Virtue cada persona del equipo se identifica con su documento.</li>
        <li>Los datos del gimnasio, para crear su cuenta.</li>
      </ul>
      <p>No usamos tus datos para publicidad ni los vendemos. El sitio de Virtue no usa rastreadores.</p>

      <h2>4. Por cuánto tiempo</h2>
      <p>
        Si no confirmas el registro en 24 horas, tus datos personales se borran de él. Si lo confirmas, se conservan mientras el gimnasio use Virtue y, después, durante [plazo por definir] o el
        tiempo que exija la ley.
      </p>

      <h2>5. Quién más los trata</h2>
      <p>Usamos proveedores para alojar el servicio y enviar correos: [lista de proveedores y país]. Solo pueden usar los datos para eso.</p>

      <h2>6. Tus derechos</h2>
      <p>La Ley 1581 de 2012 te da derecho a:</p>
      <ul>
        <li>Conocer, actualizar y rectificar tus datos.</li>
        <li>Pedir prueba de la autorización que diste.</li>
        <li>Saber, si lo preguntas, qué uso les hemos dado.</li>
        <li>Revocar la autorización o pedir que los suprimamos, cuando no haya un deber legal o contractual de conservarlos.</li>
        <li>Acceder gratis a los datos que hayamos tratado.</li>
        <li>Presentar una queja ante la Superintendencia de Industria y Comercio, después de haber hecho el trámite con nosotros.</li>
      </ul>

      <h2>7. Cómo ejercerlos</h2>
      <p>
        Escribe a {CONTACT_EMAIL || '[correo de contacto]'} con tu nombre, tu documento y lo que pides. Respondemos las consultas en un máximo de 10 días hábiles y los reclamos en un máximo de 15
        días hábiles; si necesitamos más tiempo, te diremos por qué y hasta cuándo, dentro de lo que permite la ley.
      </p>

      <h2>8. Desde cuándo rige</h2>
      <p>Esta versión rige desde su fecha de publicación. Si cambia algo importante sobre para qué usamos tus datos, te lo informaremos antes y pediremos otra autorización cuando la ley lo exija.</p>
    </PublishedText>
  )
}
