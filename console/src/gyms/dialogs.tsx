import { useState } from 'react'
import { SelectField, TextAreaField, TextField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { price } from '@/site/price'
import type { Plan } from '../plans/api'
import type { GymDetail, Period, Subscription } from './api'
import { PERIOD } from './words'

// Each says what will happen before it happens; suspending also asks for the gym's short code (015 FR-030).

/** With what was done, when it was. */
type Close = (said?: string) => void

export function SuspendDialog({ gym, onClose }: { gym: GymDetail; onClose: Close }) {
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  return (
    <FormDialog title={`Suspender ${gym.name}`} submitLabel="Suspender" destructive ready={typed.trim() === gym.slug && reason.trim().length >= 3} onClose={onClose}>
      {(refusal) => (
        <>
          <input type="hidden" name="intent" value="suspend" />
          <p className="text-muted-ink">Nadie podrá entrar a este gimnasio: ni su personal ni sus clientes. Sus datos quedan intactos y puedes levantar la suspensión cuando quieras.</p>
          <TextAreaField
            name="reason"
            label="Motivo"
            required
            maxLength={500}
            hint="Solo lo ven los operadores de Virtue, nunca el gimnasio."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            error={refusal?.fields.reason}
          />
          <TextField
            name="slug"
            label={`Escribe ${gym.slug} para confirmar`}
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </>
      )}
    </FormDialog>
  )
}

export function LiftDialog({ gym, onClose }: { gym: GymDetail; onClose: Close }) {
  return (
    <FormDialog title={`Levantar la suspensión de ${gym.name}`} submitLabel="Levantar" onClose={onClose}>
      {() => (
        <>
          <input type="hidden" name="intent" value="lift" />
          <p className="text-muted-ink">
            {gym.openCauses.includes('SUBSCRIPTION')
              ? 'Seguirá cerrado, porque su suscripción está cancelada. Para abrirlo también hay que restaurarla.'
              : 'Su personal y sus clientes podrán entrar otra vez de inmediato.'}
          </p>
        </>
      )}
    </FormDialog>
  )
}

const TITLES = { attach: 'Poner en un plan', move: 'Cambiar de plan', restore: 'Restaurar la suscripción' }

interface PlanDialogProps {
  intent: keyof typeof TITLES
  gym: GymDetail
  subscription?: Subscription & { etag: string }
  plans: Plan[]
  onClose: Close
}

/** Attaching, moving and restoring choose the same two things: a plan and how often it is paid. */
export function PlanDialog({ intent, gym, subscription, plans, onClose }: PlanDialogProps) {
  // A withdrawn plan is kept by who has it, and offered to nobody else.
  const choices = plans.filter((plan) => plan.status === 'OFFERED' || plan.id === subscription?.plan.id)
  const [planId, setPlanId] = useState(subscription?.plan.id ?? choices[0]?.id ?? '')
  const [period, setPeriod] = useState<Period>(subscription?.period ?? 'MONTHLY')
  const chosen = choices.find((plan) => plan.id === planId)
  const same = intent === 'move' && planId === subscription?.plan.id && period === subscription.period
  const effect = {
    attach: 'Queda con ese plan desde ya.',
    move: 'El cambio rige desde ya. El gimnasio sigue abierto y sus datos no cambian.',
    restore: gym.openCauses.includes('OPERATOR')
      ? 'La suscripción vuelve a estar activa, pero el gimnasio sigue cerrado mientras Virtue lo tenga suspendido.'
      : 'La suscripción vuelve a estar activa y el gimnasio abre otra vez.',
  }[intent]

  return (
    <FormDialog title={TITLES[intent]} submitLabel={intent === 'restore' ? 'Restaurar' : intent === 'move' ? 'Cambiar' : 'Poner en el plan'} ready={chosen !== undefined && !same} onClose={onClose}>
      {(refusal) => (
        <>
          <input type="hidden" name="intent" value={intent} />
          <input type="hidden" name="version" value={subscription?.etag ?? ''} />
          <SelectField
            name="planId"
            label="Plan"
            options={choices.map((plan) => [plan.id, plan.status === 'OFFERED' ? plan.name : `${plan.name} (retirado)`] as const)}
            value={planId}
            onChange={(event) => setPlanId(event.target.value)}
            error={refusal?.fields.planId}
          />
          <SelectField
            name="period"
            label="Pago"
            options={[
              ['MONTHLY', 'Mensual'],
              ['YEARLY', 'Anual'],
            ]}
            value={period}
            onChange={(event) => setPeriod(event.target.value as Period)}
          />
          {subscription && intent === 'move' && (
            <p className="text-sm text-muted-ink">
              Hoy tiene {subscription.plan.name}, {PERIOD[subscription.period]}.
            </p>
          )}
          {chosen && (
            <p>
              <span className="font-medium">
                {chosen.name}, {PERIOD[period]}: {price(period === 'MONTHLY' ? chosen.monthlyPrice : chosen.yearlyPrice, chosen.currency)}.
              </span>{' '}
              <span className="text-muted-ink">{effect}</span>
            </p>
          )}
        </>
      )}
    </FormDialog>
  )
}
