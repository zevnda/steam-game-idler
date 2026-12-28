import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, toast } from '@heroui/react'
import { CheckIcon, CopyIcon, DownloadIcon } from '@/shared/icons'
import { invoke } from '@/shared/utils/invoke'

const toPng = async (canvas: HTMLCanvasElement) => {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('no picture')
  return blob.arrayBuffer()
}

interface RecapButtonsProps {
  // Part of the file name, letters, digits and dashes only
  name: string
  // `null` while there's nothing to save yet
  getPicture: () => HTMLCanvasElement | null
  isDisabled: boolean
}

export const RecapButtons = ({ name, getPicture, isDisabled }: RecapButtonsProps) => {
  const { t } = useTranslation()
  const [isSaving, setIsSaving] = useState(false)
  const [isCopied, setIsCopied] = useState(false)

  const save = async () => {
    const picture = getPicture()
    if (!picture) return
    setIsSaving(true)
    try {
      const png = await toPng(picture)
      if (await invoke<boolean>('save_recap', png, { headers: { card: name } })) {
        toast.success(t('common.status.saved'))
      }
    } catch (error) {
      console.error('Error in (save_recap):', error)
      toast.danger(t('common.errors.generic', { code: String(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  const copy = async () => {
    const picture = getPicture()
    if (!picture) return
    try {
      await invoke('copy_recap', await toPng(picture))
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch (error) {
      console.error('Error in (copy_recap):', error)
      toast.danger(t('common.copyFailed'))
    }
  }

  return (
    <>
      <Button isDisabled={isDisabled} variant='secondary' onPress={copy}>
        {isCopied ? <CheckIcon fontSize={18} /> : <CopyIcon fontSize={18} />}
        {t('common.actions.copy')}
      </Button>
      <Button isDisabled={isDisabled} isPending={isSaving} onPress={save}>
        <DownloadIcon fontSize={18} />
        {t('common.actions.save')}
      </Button>
    </>
  )
}
