import { useQuery } from '@tanstack/react-query'
import { useAuth } from './auth'
import { supportQuery } from './support'
import type { OrderItem } from './userMenuPrefs'

/** Whether an account-menu entry is on offer for this account. Support follows the sidebar's own rule: only when it is switched on. */
export function useUserMenuAvailable() {
  const { me } = useAuth()
  const { data: support } = useQuery({ ...supportQuery, enabled: !!me })
  return (id: OrderItem) => id !== 'support' || !!support?.visible
}
