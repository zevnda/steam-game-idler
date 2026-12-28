import { InventoryManagerPage } from '@/features/inventory-manager/components/InventoryManagerPage'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'

// Keyed by account, so switching starts the page over instead of leaving the last account's items,
// badges and gems on screen.
const DashboardInventoryManagerPage = () => {
  const account = useSessionStore(state => state.account)
  return <InventoryManagerPage key={account ? getAccountKey(account) : 'none'} />
}

export default DashboardInventoryManagerPage
