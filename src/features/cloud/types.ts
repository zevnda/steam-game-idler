// Mirrors src-tauri/src/cloud/client.rs::Membership
export interface CloudMembership {
  status: 'new' | 'waiting' | 'accepted' | 'missed' | 'declined'
  // Unix seconds. Only while there's no account in the Cloud yet
  startBy: number | null
}

export interface CloudAnswers {
  uses: string[]
  hours: string
  accounts: string
  price: string
}

// Mirrors src-tauri/src/cloud/live.rs::CloudAccount
export interface CloudAccount {
  steamId: string
  username: string
  // `paused`: the owner of SGI has the whole Cloud stopped for now
  status: 'starting' | 'running' | 'signed_out' | 'stopped' | 'paused'
  // Unix seconds
  runningSince: number | null
  // Of the last 7 days that it was meant to run, in percent. Null in the first minutes
  uptime: number | null
}

// Mirrors src-tauri/src/cloud/live.rs::CloudState
export interface CloudState {
  online: boolean
  // This computer, among the devices that can control it
  device: number | null
  accounts: CloudAccount[]
}
