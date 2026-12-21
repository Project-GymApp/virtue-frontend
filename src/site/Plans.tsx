import { Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { PlanCard } from './PlanCard'
import { useOptions } from './useOptions'

/** The plans on offer now. The page's HTML holds their place, never a price that could go stale (R-1113). */
export function Plans() {
  const { options, read } = useOptions()

  if (options.status === 'failed') {
    return (
      <div className="flex flex-col items-start gap-3">
        <Unavailable what="Planes" detail="No pudimos leer los planes. El resto de la página sí está al día." />
        <Button variant="outline" onClick={read}>
          Intentar de nuevo
        </Button>
      </div>
    )
  }
  if (options.status === 'loading') {
    return (
      <output aria-label="Cargando los planes" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <span key={n} className="flex h-56 flex-col gap-4 rounded-xl border border-line bg-surface p-6 max-sm:not-first:hidden">
            <span className="skeleton w-1/3" />
            <span className="skeleton w-2/3" />
            <span className="skeleton w-1/2" />
          </span>
        ))}
      </output>
    )
  }
  if (options.plans.length === 0) {
    return (
      <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-6">
        <h3 className="text-lg">El registro todavía no está abierto</h3>
        <p className="text-muted-ink">Aún no hay planes para elegir. Cuando los haya, aparecerán aquí.</p>
      </div>
    )
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {options.plans.map((plan) => (
        <li key={plan.id}>
          <PlanCard plan={plan}>
            <Button asChild className="w-full">
              <a href={`/registro?plan=${plan.id}&periodo=MONTHLY`} aria-label={`Registrar mi gimnasio con ${plan.name}`} className="text-white no-underline hover:text-white">
                Elegir este plan
              </a>
            </Button>
          </PlanCard>
        </li>
      ))}
    </ul>
  )
}
