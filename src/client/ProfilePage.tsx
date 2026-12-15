import type { ReactNode } from 'react'
import { useLoaderData } from 'react-router'
import { PageHeader } from '@/components/page'
import { myProfile } from './api'

// `/mi/perfil`: the client's record as the gym holds it (013 FR-020). Read only until US7.

export async function loader() {
  return myProfile()
}

export function Component() {
  const profile = useLoaderData<typeof loader>()
  const rows: [string, ReactNode][] = [
    ['Documento', `${profile.documentType} ${profile.documentNumber}`],
    ['Correo', profile.email],
    ['Teléfono', profile.phone],
    ...profile.fields.map((f): [string, ReactNode] => [f.label, f.value]),
  ]
  return (
    <>
      <PageHeader title={`${profile.firstName} ${profile.lastName}`} description="Tus datos como los tiene el gimnasio." />
      <dl className="grid gap-3 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-ink">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </>
  )
}
