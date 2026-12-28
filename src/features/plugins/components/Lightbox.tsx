import { useEffect } from 'react'
import { Button, Modal } from '@heroui/react'
import { ChevronLeftIcon, ChevronRightIcon } from '@/shared/icons'

interface LightboxProps {
  images: string[]
  // Which one is open, null for none.
  index: number | null
  onChange: (index: number | null) => void
}

// Pictures at full size, with the arrow keys or buttons to go between them.
export const Lightbox = ({ images, index, onChange }: LightboxProps) => {
  const move = (step: number) =>
    index !== null && onChange((index + step + images.length) % images.length)

  // Heard wherever the focus is, which may be on one of the buttons.
  useEffect(() => {
    if (index === null) return
    const listen = ({ key }: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[key]
      if (step) onChange((index + step + images.length) % images.length)
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [images.length, index, onChange])

  return (
    <Modal isOpen={index !== null} onOpenChange={open => !open && onChange(null)}>
      <Modal.Backdrop variant='blur'>
        <Modal.Container className='sm:px-16 sm:py-14' size='full'>
          <Modal.Dialog
            aria-label='Screenshot'
            className='flex items-center justify-center overflow-visible bg-transparent p-0 shadow-none'
            // The space around the picture belongs to the dialog, so it has to close it as well.
            onClick={event => event.target === event.currentTarget && onChange(null)}
          >
            {index !== null && (
              // eslint-disable-next-line @next/next/no-img-element -- from the plugin's release, and a static export has no optimiser
              <img
                key={images[index]}
                alt=''
                className='max-h-full max-w-full rounded-xl object-contain shadow-2xl'
                src={images[index]}
              />
            )}
            {images.length > 1 && (
              <>
                <Button
                  isIconOnly
                  aria-label='Previous'
                  className='absolute top-1/2 -left-12 -translate-y-1/2'
                  variant='secondary'
                  onPress={() => move(-1)}
                >
                  <ChevronLeftIcon fontSize={20} />
                </Button>
                <Button
                  isIconOnly
                  aria-label='Next'
                  className='absolute top-1/2 -right-12 -translate-y-1/2'
                  variant='secondary'
                  onPress={() => move(1)}
                >
                  <ChevronRightIcon fontSize={20} />
                </Button>
              </>
            )}
            <Modal.CloseTrigger className='-top-11 -right-12' />
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
