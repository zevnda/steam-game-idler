import type { AccountKey } from '@/shared/stores/sessionStore'
import type { AccountFeature } from '../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccountActivity } from '../hooks/useAccountActivity'
import {
  ACCOUNT_FEATURES,
  canStartFeature,
  FEATURE_LABEL_KEYS,
  featureErrorKey,
  isFeatureRunning,
  startFeature,
  stopFeature,
} from '../utils/accountFeatures'
import { AccountOverviewCard } from './AccountOverviewCard'
import { Button, Dropdown, Modal, toast } from '@heroui/react'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { ChevronDownIcon, PlayIcon, StopIcon } from '@/shared/icons'
import { useAccountSummaryStore } from '@/shared/stores/accountSummaryStore'
import { useAgentReauthStore } from '@/shared/stores/agentReauthStore'
import { useProModalStore } from '@/shared/stores/proModalStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { useSubscriptionStore } from '@/shared/stores/subscriptionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'
import { computeAllowedAccountKeys, tierForAccount } from '@/shared/utils/subscriptionAccess'

interface AccountsOverviewModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  // Makes an account the active one and shows `path`, or its games
  onSwitch: (key: AccountKey, path?: string) => void
  onReauth: (key: AccountKey) => void
}

const AccountsOverview = ({
  onOpenChange,
  onSwitch,
  onReauth,
}: Omit<AccountsOverviewModalProps, 'isOpen'>) => {
  const { t } = useTranslation()
  const accounts = useSessionStore(state => state.accounts)
  const activeAccountKey = useSessionStore(state => state.activeAccountKey)
  const summaries = useAccountSummaryStore(state => state.summaries)
  const reauthEntries = useAgentReauthStore(state => state.entries)
  const subscriptionTier = useSubscriptionStore(state => state.subscriptionTier)
  const openProModalWithTier = useProModalStore(state => state.openWithTier)
  const { activity, today, refresh } = useAccountActivity()
  const [pending, setPending] = useState<{
    key: AccountKey
    feature: AccountFeature | 'manual'
  } | null>(null)
  const [isBusyWithAll, setIsBusyWithAll] = useState(false)
  const allowedKeys = computeAllowedAccountKeys(accounts, subscriptionTier)

  const toastError = (key: AccountKey, feature: AccountFeature, error: unknown) => {
    const code = String(error)
    const name = summaries[key]?.personaName
    const message = t(featureErrorKey(feature, code), { code })
    toast.danger(name ? `${name}: ${message}` : message)
  }

  const close = () => onOpenChange(false)

  const start = async (key: AccountKey, feature: AccountFeature) => {
    if (!allowedKeys.has(key)) {
      close()
      openProModalWithTier(tierForAccount(accounts, key))
      return
    }
    setPending({ key, feature })
    try {
      const outcome = await startFeature(accounts[key], feature, subscriptionTier)
      if (outcome === 'needsCookies') {
        close()
        onSwitch(key, '/dashboard/card-farming')
        return
      }
      logFrontendInfo('accountsOverview', 'user started a feature', { feature })
      await refresh()
    } catch (error) {
      console.error('Error in (startFeature):', error)
      toastError(key, feature, error)
    } finally {
      setPending(null)
    }
  }

  const stop = async (key: AccountKey, feature: AccountFeature | 'manual') => {
    const account = accounts[key]
    setPending({ key, feature })
    try {
      if (feature === 'manual') await invoke('stop_owner_idling', { account, owner: 'manual' })
      else await stopFeature(account, feature)
      logFrontendInfo('accountsOverview', 'user stopped a feature', { feature })
      await refresh()
    } catch (error) {
      console.error('Error in (stopFeature):', error)
      toastError(key, feature === 'manual' ? 'autoIdle' : feature, error)
    } finally {
      setPending(null)
    }
  }

  // Skips accounts that can't start it: already running, nothing queued, signed out or over the plan's
  // limit. One without a Steam Community session is skipped too, since it needs its own page for that.
  const startOnAll = async (feature: AccountFeature) => {
    setIsBusyWithAll(true)
    logFrontendInfo('accountsOverview', 'user started a feature on every account', { feature })
    for (const [key, account] of Object.entries(accounts)) {
      const current = activity[key]
      if (!current || reauthEntries[key] || !allowedKeys.has(key)) continue
      if (isFeatureRunning(current, feature) || !canStartFeature(current, feature)) continue
      try {
        await startFeature(account, feature, subscriptionTier)
      } catch (error) {
        console.error('Error in (startFeature) for every account:', error)
        toastError(key, feature, error)
      }
    }
    await refresh()
    setIsBusyWithAll(false)
  }

  const stopAll = async () => {
    setIsBusyWithAll(true)
    logFrontendInfo('accountsOverview', 'user stopped everything on every account')
    await Promise.all(
      Object.keys(activity).map(key =>
        invoke('stop_all_idling', { account: accounts[key] }).catch(error =>
          console.error('Error in (stop_all_idling) for every account:', error),
        ),
      ),
    )
    await refresh()
    setIsBusyWithAll(false)
  }

  return (
    <>
      <Modal.Header className='flex-row items-center gap-2 pr-10'>
        <Modal.Heading className='flex-1'>{t('common.tabs.overview')}</Modal.Heading>
        <Button isDisabled={isBusyWithAll} size='sm' variant='danger-soft' onPress={stopAll}>
          <StopIcon fontSize={14} />
          {t('dashboard.idling.stopAll')}
        </Button>
        <Dropdown.Root>
          <Button isPending={isBusyWithAll} size='sm'>
            <PlayIcon fontSize={14} />
            {t('dashboard.sidebar.accountSwitcher.startAll')}
            <ChevronDownIcon fontSize={14} />
          </Button>
          <Dropdown.Popover placement='bottom end'>
            <Dropdown.Menu aria-label='Feature to start on every account'>
              {ACCOUNT_FEATURES.map(feature => (
                <Dropdown.Item
                  key={feature}
                  id={feature}
                  textValue={t(FEATURE_LABEL_KEYS[feature])}
                  onAction={() => startOnAll(feature)}
                >
                  {t(FEATURE_LABEL_KEYS[feature])}
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown.Root>
        <Modal.CloseTrigger />
      </Modal.Header>
      <Modal.Body>
        <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
          {Object.entries(accounts).map(([key, account]) => (
            <AccountOverviewCard
              key={key}
              account={account}
              accountKey={key}
              activity={activity[key]}
              isActive={key === activeAccountKey}
              requiredTier={allowedKeys.has(key) ? null : tierForAccount(accounts, key)}
              pendingFeature={pending?.key === key ? pending.feature : null}
              today={today[key]}
              onReauth={() => {
                close()
                onReauth(key)
              }}
              onStart={feature => start(key, feature)}
              onStop={feature => stop(key, feature)}
              onSwitch={() => {
                close()
                if (allowedKeys.has(key)) onSwitch(key)
                else openProModalWithTier(tierForAccount(accounts, key))
              }}
            />
          ))}
        </div>
      </Modal.Body>
    </>
  )
}

// Every signed-in account at a glance, with controls. Opened from the account picker, which only offers
// it with two or more accounts.
export const AccountsOverviewModal = ({ isOpen, ...props }: AccountsOverviewModalProps) => (
  <Modal isOpen={isOpen} onOpenChange={props.onOpenChange}>
    <Modal.Backdrop>
      <ModalDragRegion />
      <Modal.Container scroll='inside' size='lg'>
        <Modal.Dialog className='sm:max-w-4xl'>
          {/* Its own component so it only keeps asking for updates while it's open */}
          <AccountsOverview {...props} />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  </Modal>
)
