import { useRouteLoaderData } from 'react-router'
import type { ClientGym } from './ClientShell'

export const useClientGym = () => useRouteLoaderData('client') as ClientGym
