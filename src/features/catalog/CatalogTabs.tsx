import { useLocation } from 'react-router'
import { Tabs } from '@/components/Tabs'
import { screenFor } from '@/routes'
import { useCan } from '@/session/can'

/** Plans and promotions: the two halves of the catalog, each shown to whoever may read it. */
export function CatalogTabs() {
  const can = useCan()
  const { pathname } = useLocation()
  const tabs = [
    { to: '/catalogo/planes', label: 'Planes' },
    { to: '/catalogo/promociones', label: 'Promociones' },
  ]
  return <Tabs label="Catálogo" tabs={tabs.filter((tab) => can(screenFor(tab.to)?.needs)).map((tab) => ({ ...tab, current: pathname === tab.to }))} />
}
