import { useRouteLoaderData } from 'react-router'
import type { ClientGym } from './ClientShell'

/** The gym the client area loaded once, in its shell. */
export const useClientGym = () => useRouteLoaderData('client') as ClientGym
