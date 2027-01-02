import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEVICES_EVENT } from './ConnectPhoneModal'
import { Button, Modal, Skeleton, toast } from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

export interface Device {
  id: number
  name: string
  // Unix seconds
  created: number
  lastSeen: number
}

const formatDay = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { dateStyle: 'medium' })

const DeviceList = () => {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const thisDevice = useCloudStore(state =>
    account ? state.states[getAccountKey(account)]?.device : null,
  )
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)

  const load = useCallback(
    () =>
      invoke<Device[]>('get_cloud_devices', { account }).then(setDevices, error => {
        toast.danger(t('common.errors.generic', { code: String(error) }))
      }),
    [account, t],
  )

  useEffect(() => {
    void load()
    const unlisten = listen(DEVICES_EVENT, () => void load())
    return () => {
      unlisten.then(stop => stop())
    }
  }, [load])

  const remove = async (device: number) => {
    setRemoving(device)
    try {
      await invoke('remove_cloud_device', { account, device })
      await load()
    } catch (error) {
      toast.danger(t('common.errors.generic', { code: String(error) }))
    } finally {
      setRemoving(null)
    }
  }

  if (!devices) return <Skeleton className='h-14 w-full rounded-xl' />

  return (
    <ul className='max-h-80 divide-y divide-separator overflow-y-auto'>
      {/* This one first. It can't disconnect itself, that's what removing the account is for */}
      {[...devices]
        .sort((a, b) => Number(b.id === thisDevice) - Number(a.id === thisDevice))
        .map(({ id, name, created }) => (
          <li key={id} className='flex min-h-14 items-center justify-between gap-3 py-2.5'>
            <div className='min-w-0'>
              <p className='truncate text-sm font-semibold text-foreground'>{name}</p>
              <p className='text-xs text-muted'>
                {id === thisDevice ? 'This PC' : `Connected ${formatDay(created)}`}
              </p>
            </div>
            {id !== thisDevice && (
              <Button
                isDisabled={removing !== null}
                isPending={removing === id}
                size='sm'
                variant='danger-soft'
                onPress={() => remove(id)}
              >
                Disconnect
              </Button>
            )}
          </li>
        ))}
    </ul>
  )
}

// The phones and PCs that can control this account's Cloud
export const DevicesModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => (
  <Modal isOpen={isOpen} onOpenChange={open => !open && onClose()}>
    <Modal.Backdrop className='no-scrollbar-flash'>
      <ModalDragRegion />
      <Modal.Container>
        <Modal.Dialog className='max-w-md'>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>Connected devices</Modal.Heading>
          </Modal.Header>
          <Modal.Body>{isOpen ? <DeviceList /> : null}</Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  </Modal>
)
