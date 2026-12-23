import { SelectField } from '@/components/fields'
import type { GymBranch } from '../api'

export function BranchChoice({ branches, branchId, onChange }: { branches: GymBranch[]; branchId: string; onChange: (branchId: string) => void }) {
  if (branches.length < 2) return null
  return (
    <div className="max-w-xs">
      <SelectField
        name="sede"
        label="Ver planes y clases de"
        value={branchId}
        onChange={(event) => onChange(event.target.value)}
        options={[['', 'Todas las sedes'], ...branches.map((branch) => [branch.branchId, branch.name] as const)]}
      />
    </div>
  )
}
