import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertDialog, Button, toast } from '@heroui/react'
import { TrashIcon } from '@/shared/icons'
import { usePluginsStore } from '@/shared/stores/pluginsStore'
import { invoke } from '@/shared/utils/invoke'

export const RemoveAllPlugins = () => {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)

  const removeAll = async () => {
    setIsRemoving(true)
    // One failing doesn't keep the rest.
    for (const { manifest } of usePluginsStore.getState().plugins) {
      try {
        await invoke('remove_plugin', { pluginId: manifest.id, keepData: false })
      } catch (error) {
        toast.danger(t('dashboard.plugins.actionFailed', { error: String(error) }))
      }
    }
    setIsRemoving(false)
    setIsOpen(false)
  }

  return (
    <>
      <Button variant='danger-soft' onPress={() => setIsOpen(true)}>
        <TrashIcon fontSize={18} />
        {t('dashboard.plugins.removeAll.button')}
      </Button>
      <AlertDialog isOpen={isOpen} onOpenChange={open => !isRemoving && setIsOpen(open)}>
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                <AlertDialog.Heading>{t('dashboard.plugins.removeAll.title')}</AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Body>{t('dashboard.plugins.removeAll.description')}</AlertDialog.Body>
              <AlertDialog.Footer>
                <Button
                  isDisabled={isRemoving}
                  variant='secondary'
                  onPress={() => setIsOpen(false)}
                >
                  {t('common.actions.cancel')}
                </Button>
                <Button isPending={isRemoving} variant='danger' onPress={removeAll}>
                  {t('dashboard.plugins.removeAll.button')}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </>
  )
}
