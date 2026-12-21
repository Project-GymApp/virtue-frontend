import { useLocation } from 'react-router'
import { Tabs } from '@/components/Tabs'
import { screenFor } from '@/routes'
import { useCan } from '@/session/can'

/** The timetable and the activities it is made of, each shown to whoever may open it. */
export function SchedulingTabs() {
  const can = useCan()
  const { pathname } = useLocation()
  const tabs = [
    { to: '/horario', label: 'Horario' },
    { to: '/horario/actividades', label: 'Actividades' },
    { to: '/horario/sin-instructor', label: 'Necesitan instructor' },
    { to: '/horario/ajustes', label: 'Ajustes' },
  ]
  return <Tabs label="Horario" tabs={tabs.filter((tab) => can(screenFor(tab.to)?.needs)).map((tab) => ({ ...tab, current: pathname === tab.to }))} />
}
