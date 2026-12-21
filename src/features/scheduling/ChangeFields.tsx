import { SelectField, TextField } from '@/components/fields'
import type { FormRefusal } from '@/lib/forms'
import type { Employee } from '@/features/staff/api'
import { leaderName } from './leaders'

/**
 * Time, leader and capacity, as they are now; the leader list only when staff can be read. A leader who left
 * stays as the chosen value, said so, or the list would silently propose somebody else.
 */
export function ChangeFields({ now, leaders, refusal }: { now: { startTime: string; endTime: string; leaderStaffId: string; capacity: number }; leaders: Employee[] | null; refusal?: FormRefusal }) {
  const options = leaders?.map((e) => [e.staffId, leaderName(e)] as const) ?? []
  const gone = !options.some(([id]) => id === now.leaderStaffId)
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="startTime" label="Inicio" type="time" required defaultValue={now.startTime} error={refusal?.fields.startTime} />
        <TextField name="endTime" label="Fin" type="time" required defaultValue={now.endTime} error={refusal?.fields.endTime} />
      </div>
      {leaders && (
        <SelectField name="leaderStaffId" label="La dirige" defaultValue={now.leaderStaffId} error={refusal?.fields.leaderStaffId} options={gone ? [[now.leaderStaffId, 'Ya no está activa: elige a otra persona'], ...options] : options} />
      )}
      <TextField name="capacity" label="Cupo" type="number" inputMode="numeric" min={1} max={1000} step={1} required defaultValue={now.capacity} error={refusal?.fields.capacity} />
    </>
  )
}
