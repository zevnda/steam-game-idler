import type { BadgeCraftRequest, BadgeKey, CraftableBadge } from '../../types'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { badgeKeyOf, XP_PER_BADGE_LEVEL } from '../../hooks/useBadgeCrafting'
import { Button, Checkbox, cn, Modal } from '@heroui/react'
import { GameThumbnail } from '@/shared/components/GameThumbnail'
import { InputField } from '@/shared/components/InputField'
import { ModalDragRegion } from '@/shared/components/ModalDragRegion'
import { SparklesIcon } from '@/shared/icons'

interface CraftAllModalProps {
  isOpen: boolean
  badges: CraftableBadge[]
  // Regular badges the user unticked here before - they start unticked again.
  exclusions: BadgeKey[]
  onOpenChange: (open: boolean) => void
  onExcludedChange: (badge: BadgeKey, excluded: boolean) => void
  onConfirm: (requests: BadgeCraftRequest[]) => void
}

// "Craft all" (Gamer) opens this review list rather than crafting straight away, since crafting is
// permanent: every craftable badge with a tick box and a level count, and the total at the bottom.
//
// What starts ticked: every regular badge except ones unticked here on an earlier visit (saved per
// account). Foil badges always start unticked - a foil badge has one level and uses rare cards that
// are usually worth more sold than crafted, so including one should be a choice made each time
// rather than something remembered.
export const CraftAllModal = ({
  isOpen,
  badges,
  exclusions,
  onOpenChange,
  onExcludedChange,
  onConfirm,
}: CraftAllModalProps) => {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [levels, setLevels] = useState<Record<string, number>>({})

  // Reset to the defaults each time the list opens, not while it's open (the exclusions list
  // changes under it as boxes are ticked).
  useEffect(() => {
    if (!isOpen) return
    const excluded = new Set(exclusions.map(badgeKeyOf))
    setSelected(
      new Set(
        badges.filter(badge => !badge.foil && !excluded.has(badgeKeyOf(badge))).map(badgeKeyOf),
      ),
    )
    setLevels(Object.fromEntries(badges.map(badge => [badgeKeyOf(badge), badge.craftableLevels])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const toggle = (badge: CraftableBadge) => {
    const key = badgeKeyOf(badge)
    const isSelecting = !selected.has(key)
    setSelected(prev => {
      const next = new Set(prev)
      if (isSelecting) next.add(key)
      else next.delete(key)
      return next
    })
    if (!badge.foil) onExcludedChange({ appId: badge.appId, foil: false }, !isSelecting)
  }

  const requests = useMemo(
    () =>
      badges
        .filter(badge => selected.has(badgeKeyOf(badge)))
        .map(badge => ({
          appId: badge.appId,
          foil: badge.foil,
          levels: levels[badgeKeyOf(badge)] ?? badge.craftableLevels,
        })),
    [badges, selected, levels],
  )
  const totalLevels = requests.reduce((sum, request) => sum + request.levels, 0)

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop>
        <ModalDragRegion />
        <Modal.Container scroll='inside' size='lg'>
          <Modal.Dialog>
            <Modal.Header className='flex-col items-start gap-1'>
              <Modal.Heading>{t('dashboard.inventoryManager.badges.craftAll')}</Modal.Heading>
              <p className='text-sm text-muted'>
                {t('dashboard.inventoryManager.badges.confirm.warning')}
              </p>
              <Modal.CloseTrigger />
            </Modal.Header>
            <Modal.Body>
              <ul className='flex flex-col gap-2'>
                {badges.map(badge => {
                  const key = badgeKeyOf(badge)
                  const isSelected = selected.has(key)
                  const rowLevels = levels[key] ?? badge.craftableLevels
                  const name = badge.appName || String(badge.appId)
                  return (
                    <li
                      key={key}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border border-border bg-surface p-2 pr-3 transition-opacity',
                        !isSelected && 'opacity-60',
                      )}
                    >
                      <Checkbox
                        aria-label={name}
                        isSelected={isSelected}
                        onChange={() => toggle(badge)}
                      >
                        <Checkbox.Content>
                          <Checkbox.Control className='bg-field text-foreground hover:bg-field-hover'>
                            <Checkbox.Indicator />
                          </Checkbox.Control>
                        </Checkbox.Content>
                      </Checkbox>
                      <div className='w-24 shrink-0'>
                        <GameThumbnail appId={badge.appId} name={name} />
                      </div>
                      <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                        <span className='flex min-w-0 items-center gap-1.5 text-sm font-semibold'>
                          <span className='truncate' title={name}>
                            {name}
                          </span>
                          {badge.foil && (
                            <span className='inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent/15 px-1.5 py-px text-[11px] font-semibold text-accent'>
                              <SparklesIcon aria-hidden fontSize={11} />
                              {t('dashboard.inventoryManager.filter.foil')}
                            </span>
                          )}
                        </span>
                        <span className='text-xs tabular-nums text-muted'>
                          {t('dashboard.inventoryManager.badges.levelChange', {
                            from: badge.currentLevel,
                            to: badge.currentLevel + rowLevels,
                            xp: rowLevels * XP_PER_BADGE_LEVEL,
                          })}
                        </span>
                      </div>
                      {badge.craftableLevels > 1 && (
                        <InputField
                          commitOnChange
                          ariaLabel={t('dashboard.inventoryManager.badges.levelsToCraft')}
                          className='w-28 shrink-0'
                          isDisabled={!isSelected}
                          maxValue={badge.craftableLevels}
                          minValue={1}
                          value={rowLevels}
                          onCommit={value => setLevels(prev => ({ ...prev, [key]: value }))}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            </Modal.Body>
            <Modal.Footer className='flex-wrap items-center justify-between gap-3'>
              <span className='text-sm tabular-nums text-muted'>
                {t('dashboard.inventoryManager.badges.total', {
                  count: requests.length,
                  xp: totalLevels * XP_PER_BADGE_LEVEL,
                })}
              </span>
              <div className='flex gap-2'>
                <Button variant='secondary' onPress={() => onOpenChange(false)}>
                  {t('common.actions.cancel')}
                </Button>
                <Button
                  isDisabled={requests.length === 0}
                  onPress={() => {
                    onConfirm(requests)
                    onOpenChange(false)
                  }}
                >
                  {t('dashboard.inventoryManager.badges.craft')}
                </Button>
              </div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
