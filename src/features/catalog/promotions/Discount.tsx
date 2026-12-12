import { Money } from '@/components/values'
import type { Promotion } from '../api'

export function Discount({ promotion }: { promotion: Pick<Promotion, 'discountType' | 'discountValue'> }) {
  return promotion.discountType === 'PERCENTAGE' ? <>{promotion.discountValue} %</> : <Money amount={promotion.discountValue} />
}
