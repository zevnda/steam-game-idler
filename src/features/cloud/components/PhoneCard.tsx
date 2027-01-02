import type { Device } from './DevicesModal'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useState } from 'react'
import { ConnectPhoneModal, DEVICES_EVENT } from './ConnectPhoneModal'
import { DevicesModal } from './DevicesModal'
import { Button } from '@heroui/react'
import { AppTooltip } from '@/shared/components/AppTooltip'
import { ListIcon, PhoneIcon } from '@/shared/icons'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendWarn } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// Connecting a phone, and how many phones and other PCs are connected already
export const PhoneCard = ({ isOnline }: { isOnline: boolean }) => {
  const account = useSessionStore(state => state.account)
  const thisDevice = useCloudStore(state =>
    account ? state.states[getAccountKey(account)]?.device : null,
  )
  const [count, setCount] = useState(0)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isListing, setIsListing] = useState(false)

  // Also counted again when the list closes, since devices can be disconnected there
  useEffect(() => {
    if (!isOnline || !thisDevice || isListing) return
    let isCancelled = false
    const load = async () => {
      try {
        const devices = await invoke<Device[]>('get_cloud_devices', { account })
        if (!isCancelled) setCount(devices.filter(({ id }) => id !== thisDevice).length)
      } catch (error) {
        // Only the count is missing then, the list says what's wrong
        logFrontendWarn('cloud', 'Could not count the connected devices', { error: String(error) })
      }
    }
    void load()
    const unlisten = listen(DEVICES_EVENT, () => void load())
    return () => {
      isCancelled = true
      unlisten.then(stop => stop())
    }
  }, [account, isListing, isOnline, thisDevice])

  return (
    <section className='flex shrink-0 items-center gap-4 rounded-2xl bg-surface p-5'>
      <span className='flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-secondary'>
        <PhoneIcon fontSize={22} />
      </span>
      <div className='min-w-0 flex-1'>
        <h2 className='text-base font-bold'>Control from your phone</h2>
        {count > 0 ? (
          <p className='flex items-center gap-2 text-sm text-muted' role='status'>
            <span className='size-2 rounded-full bg-success' />
            {count === 1 ? '1 device connected' : `${count} devices connected`}
          </p>
        ) : (
          <p className='text-sm text-muted'>
            See what&apos;s running, and start or stop games and features from anywhere.
          </p>
        )}
      </div>
      <div className='flex shrink-0 gap-2'>
        <Button isDisabled={!isOnline} variant='secondary' onPress={() => setIsConnecting(true)}>
          {count > 0 ? 'Connect another phone' : 'Connect a phone'}
        </Button>
        <AppTooltip.Root delay={300}>
          <Button
            isIconOnly
            aria-label='Connected devices'
            isDisabled={!isOnline}
            variant='secondary'
            onPress={() => setIsListing(true)}
          >
            <ListIcon fontSize={18} />
          </Button>
          <AppTooltip.Content>Connected devices</AppTooltip.Content>
        </AppTooltip.Root>
      </div>
      <DevicesModal isOpen={isListing} onClose={() => setIsListing(false)} />
      <ConnectPhoneModal isOpen={isConnecting} onClose={() => setIsConnecting(false)} />
    </section>
  )
}
