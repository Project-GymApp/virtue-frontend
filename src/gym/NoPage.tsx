import { Skeleton } from '@/components/page'
import { Button } from '@/components/ui/button'
import { nextTry } from '@/lib/publicCall'
import { GymFrame } from './GymFrame'
import type { Reading } from './useRead'

const box = 'mx-auto flex max-w-[40rem] flex-col items-start gap-4 px-5 py-16'

export function NoPage() {
  return (
    <GymFrame>
      <div className={box}>
        <h1 className="text-3xl">Esta página no está disponible</h1>
        <p className="text-muted-ink">Revisa la dirección. Si te la dio un gimnasio, pregúntale si su página está activa.</p>
        <p>
          <a href="/entrar">Entrar a mi gimnasio con su código</a>
        </p>
      </div>
    </GymFrame>
  )
}

export function NotReady<T>({ reading }: { reading: Reading<T> }) {
  const { read, again } = reading
  if (read.status !== 'failed') {
    return (
      <GymFrame>
        <div className="mx-auto max-w-[1120px] px-5 py-16">
          <Skeleton rows={4} label="Cargando la página" />
        </div>
      </GymFrame>
    )
  }
  if (read.refusal?.status === 404) return <NoPage />
  return (
    <GymFrame>
      <div className={box}>
        <h1 className="text-3xl">No podemos mostrar esta página ahora</h1>
        <p className="text-muted-ink">
          {read.refusal?.type === 'rate-limited' ? `Hubo muchas visitas seguidas desde aquí. Intenta de nuevo ${nextTry(read.refusal)}.` : 'No es algo que hayas hecho. Intenta de nuevo en un momento.'}
        </p>
        <Button variant="outline" onClick={again}>
          Intentar de nuevo
        </Button>
      </div>
    </GymFrame>
  )
}
