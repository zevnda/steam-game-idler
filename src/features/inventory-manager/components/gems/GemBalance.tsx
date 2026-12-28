import type { GemExchange, GemInventory } from '../../types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TbDiamond, TbPackage, TbPackageExport, TbPackageImport } from 'react-icons/tb'
import { AlertDialog, Button } from '@heroui/react'
import { InputField } from '@/shared/components/InputField'

const SACK_SIZE = 1000

interface GemBalanceProps {
  inventory: GemInventory
  isDisabled: boolean
  isExchanging: boolean
  onExchange: (exchange: GemExchange, sacks: number) => void
}

// How many gems and sacks the account has, with packing one into the other. Both ways are free, and
// either can be undone with the other.
export const GemBalance = ({
  inventory,
  isDisabled,
  isExchanging,
  onExchange,
}: GemBalanceProps) => {
  const { t } = useTranslation()
  const [exchange, setExchange] = useState<GemExchange | null>(null)
  const [sacks, setSacks] = useState(1)
  const max = { pack: inventory.packableSacks, unpack: inventory.sacks }

  const open = (kind: GemExchange) => {
    setSacks(1)
    setExchange(kind)
  }

  return (
    <div className='flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-border bg-surface px-5 py-4'>
      <span className='flex items-center gap-3'>
        <TbDiamond aria-hidden className='text-accent' fontSize={26} />
        <span className='flex flex-col'>
          <span className='text-xs text-muted'>{t('dashboard.inventoryManager.tabs.gems')}</span>
          <span className='text-xl leading-tight font-bold tabular-nums'>
            {inventory.gems.toLocaleString()}
          </span>
        </span>
      </span>
      <span className='flex items-center gap-3'>
        <TbPackage aria-hidden className='text-accent' fontSize={26} />
        <span className='flex flex-col'>
          <span className='text-xs text-muted'>{t('dashboard.inventoryManager.gems.sacks')}</span>
          <span className='text-xl leading-tight font-bold tabular-nums'>
            {inventory.sacks.toLocaleString()}
          </span>
        </span>
      </span>
      <div className='ml-auto flex gap-2'>
        <Button
          isDisabled={isDisabled || max.pack === 0}
          isPending={isExchanging}
          variant='secondary'
          onPress={() => open('pack')}
        >
          <TbPackageImport fontSize={18} />
          {t('dashboard.inventoryManager.gems.pack')}
        </Button>
        <Button
          isDisabled={isDisabled || max.unpack === 0}
          isPending={isExchanging}
          variant='secondary'
          onPress={() => open('unpack')}
        >
          <TbPackageExport fontSize={18} />
          {t('dashboard.inventoryManager.gems.unpack')}
        </Button>
      </div>

      <AlertDialog isOpen={exchange !== null} onOpenChange={isOpen => !isOpen && setExchange(null)}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              {exchange && (
                <>
                  <AlertDialog.Header>
                    <AlertDialog.Heading>
                      {t(`dashboard.inventoryManager.gems.${exchange}`)}
                    </AlertDialog.Heading>
                  </AlertDialog.Header>
                  <AlertDialog.Body className='flex flex-col gap-4'>
                    <div className='flex flex-wrap items-center justify-between gap-3'>
                      <span className='text-sm font-medium'>
                        {t('dashboard.inventoryManager.gems.sacks')}
                      </span>
                      <InputField
                        commitOnChange
                        ariaLabel='How many sacks'
                        className='w-32'
                        maxValue={max[exchange]}
                        minValue={1}
                        value={sacks}
                        onCommit={value => setSacks(value)}
                      />
                    </div>
                    <span className='flex items-center gap-1.5 font-semibold tabular-nums'>
                      <TbDiamond aria-hidden className='text-accent' fontSize={16} />
                      {exchange === 'pack' ? '−' : '+'}
                      {(sacks * SACK_SIZE).toLocaleString()}
                    </span>
                    <p className='text-sm text-muted'>
                      {t('dashboard.inventoryManager.gems.sackSize')}
                    </p>
                  </AlertDialog.Body>
                  <AlertDialog.Footer>
                    <Button variant='secondary' onPress={() => setExchange(null)}>
                      {t('common.actions.cancel')}
                    </Button>
                    <Button
                      onPress={() => {
                        onExchange(exchange, sacks)
                        setExchange(null)
                      }}
                    >
                      {t(`dashboard.inventoryManager.gems.${exchange}`)}
                    </Button>
                  </AlertDialog.Footer>
                </>
              )}
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </div>
  )
}
