import type { CraftableBadge } from '../../types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { XP_PER_BADGE_LEVEL } from '../../hooks/useBadgeCrafting'
import { AlertDialog, Button } from '@heroui/react'
import { InputField } from '@/shared/components/InputField'

interface CraftBadgeDialogProps {
  // The badge to craft, or null when the dialog is closed.
  badge: CraftableBadge | null
  onClose: () => void
  onConfirm: (badge: CraftableBadge, levels: number) => void
}

// Confirms crafting one badge - free for every tier. Crafting is permanent and uses up a full set of
// cards per level, so it always asks first and says so. When more than one level is possible, the
// user picks how many (all of them by default), e.g. to keep a set back for selling.
export const CraftBadgeDialog = ({ badge, onClose, onConfirm }: CraftBadgeDialogProps) => {
  const { t } = useTranslation()
  const [levels, setLevels] = useState(1)

  useEffect(() => {
    if (badge) setLevels(badge.craftableLevels)
  }, [badge])

  const name = badge ? badge.appName || String(badge.appId) : ''

  return (
    <AlertDialog isOpen={badge !== null} onOpenChange={open => !open && onClose()}>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>
                {t('dashboard.inventoryManager.badges.confirm.title', { name })}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            {badge && (
              <AlertDialog.Body className='flex flex-col gap-4'>
                {badge.craftableLevels > 1 && (
                  <div className='flex flex-wrap items-center justify-between gap-3'>
                    <span className='text-sm font-medium'>
                      {t('dashboard.inventoryManager.badges.levelsToCraft')}
                    </span>
                    <InputField
                      commitOnChange
                      ariaLabel={t('dashboard.inventoryManager.badges.levelsToCraft')}
                      className='w-32'
                      maxValue={badge.craftableLevels}
                      minValue={1}
                      value={levels}
                      onCommit={value => setLevels(value)}
                    />
                  </div>
                )}
                <div className='flex flex-col gap-1'>
                  <p className='font-medium tabular-nums'>
                    {t('dashboard.inventoryManager.badges.levelChange', {
                      from: badge.currentLevel,
                      to: badge.currentLevel + levels,
                      xp: levels * XP_PER_BADGE_LEVEL,
                    })}
                  </p>
                  <p className='text-sm text-muted'>
                    {t('dashboard.inventoryManager.badges.confirm.warning')}
                  </p>
                </div>
              </AlertDialog.Body>
            )}
            <AlertDialog.Footer>
              <Button variant='secondary' onPress={onClose}>
                {t('common.actions.cancel')}
              </Button>
              <Button
                onPress={() => {
                  if (badge) onConfirm(badge, levels)
                  onClose()
                }}
              >
                {t('dashboard.inventoryManager.badges.craft')}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
