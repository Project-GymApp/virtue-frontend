import type { GymBranch } from '../api'

export function Branches({ branches }: { branches: GymBranch[] }) {
  if (branches.length === 0) return null
  return (
    <section aria-labelledby="sedes-titulo" className="flex flex-col gap-4">
      <h2 id="sedes-titulo" className="text-2xl">
        {branches.length === 1 ? 'Dónde está' : 'Sedes'}
      </h2>
      <ul className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {branches.map((branch) => (
          <li key={branch.branchId} className="flex flex-col gap-0.5 border-t border-line-strong pt-3">
            <h3 className="text-lg wrap-anywhere">{branch.name}</h3>
            {(branch.address || branch.city) && <p className="wrap-anywhere text-muted-ink">{[branch.address, branch.city].filter(Boolean).join(', ')}</p>}
            {branch.phone && (
              <p>
                <a href={`tel:${branch.phone.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-6 items-center">
                  {branch.phone}
                </a>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
