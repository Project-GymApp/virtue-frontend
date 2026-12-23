import { api } from './api'
import { Refusal } from './problem'
import type { GymOnPage, PageClass, PagePlan } from '@/gym/api'
import type { Read } from '@/gym/useRead'

export const pageGym = async () => (await api<GymOnPage>('organization', '/page-gym')).data
export const pagePlans = async () => (await api<{ items: PagePlan[] }>('catalog', '/page-plans')).data.items
export const pageWeek = async () => (await api<{ items: PageClass[] }>('scheduling', '/page-week')).data.items

export async function readOf<T>(load: () => Promise<T>): Promise<Read<T>> {
  try {
    return { status: 'ready', data: await load() }
  } catch (error) {
    if (error instanceof Refusal) return { status: 'failed', refusal: error }
    throw error
  }
}

export interface OfferRead {
  gym: Read<GymOnPage>
  plans: Read<PagePlan[]>
  week: Read<PageClass[]>
}

export async function readOffer(): Promise<OfferRead> {
  const [gym, plans, week] = await Promise.all([readOf(pageGym), readOf(pagePlans), readOf(pageWeek)])
  return { gym, plans, week }
}
