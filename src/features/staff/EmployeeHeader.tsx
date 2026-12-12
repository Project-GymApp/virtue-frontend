import { Link, useLocation } from 'react-router'
import { PageHeader, StatusBadge } from '@/components/page'
import { Tabs } from '@/components/Tabs'
import { useCan } from '@/session/can'
import { useShellData } from '@/shell/gymContext'
import type { Employee } from './api'

/** The top of an employee's two views: who they are, and links between their data and their access. */
export function EmployeeHeader({ employee, current }: { employee: Employee; current: string }) {
  const { branches } = useShellData()
  const allowed = useCan()
  const { pathname } = useLocation()
  const base = `/personal/${employee.staffId}`
  const name = `${employee.firstName} ${employee.lastName}`
  const branch = branches.find((b) => b.branchId === employee.mainBranchId)?.name
  const tabs = [
    { to: base, label: 'Datos', current: pathname === base },
    ...(allowed({ all: ['staff_authorization.read'] }) ? [{ to: `${base}/acceso`, label: 'Acceso a Virtue', current: pathname === `${base}/acceso` }] : []),
  ]
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/personal">Personal</Link> / {current === 'Datos' ? name : current}
      </nav>
      <PageHeader
        title={name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {[employee.positionName, branch].filter(Boolean).join(' · ')}
            {employee.status === 'INACTIVE' && <StatusBadge tone="neutral">Inactivo</StatusBadge>}
          </span>
        }
      />
      {tabs.length > 1 && <Tabs label="Vistas del empleado" tabs={tabs} />}
    </>
  )
}
