import { create } from 'zustand'

interface AccountsOverviewStore {
  isOpen: boolean
  setOpen: (isOpen: boolean) => void
}

// The window with what every account is doing. AccountSwitcher shows it, and the Cloud page opens it too.
export const useAccountsOverviewStore = create<AccountsOverviewStore>(set => ({
  isOpen: false,
  setOpen: isOpen => set({ isOpen }),
}))
