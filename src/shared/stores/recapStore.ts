import { create } from 'zustand'

interface RecapStore {
  // The year there's a recap of right now, for the active account. `null` when it isn't the time of year,
  // or SGI hasn't done anything for the account that year.
  year: number | null
  isOpen: boolean
  setYear: (year: number | null) => void
  open: () => void
  close: () => void
}

// The yearly recap can be opened from its banner on any page as well as from the Statistics page. Kept
// current by RecapHost.
export const useRecapStore = create<RecapStore>(set => ({
  year: null,
  isOpen: false,
  setYear: year => set({ year }),
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}))
