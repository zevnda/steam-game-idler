import Link from 'next/link'
import { CloudIcon, MonitorIcon } from '@/lib/icons'

const Device = ({
  isCloud = false,
  name,
  text,
}: {
  isCloud?: boolean
  name: string
  text: string
}) => (
  <div
    className={`flex items-center gap-4 rounded-xl p-5 ${isCloud ? 'bg-[#1d3a63]' : 'bg-[#12233f]'}`}
  >
    <span className={isCloud ? 'text-[#8fd0ff]' : 'text-[#b9cbe6]'}>
      {isCloud ? <CloudIcon fontSize={28} /> : <MonitorIcon fontSize={28} />}
    </span>
    <span className='min-w-0 flex-1'>
      <span className='block text-[17px] font-semibold text-white'>{name}</span>
      <span className='block text-[15px] text-[#b9cbe6]'>{text}</span>
    </span>
    {isCloud && (
      <span className='rounded-md bg-white/12 px-3.5 py-2 text-[15px] font-medium text-white max-sm:hidden'>
        Remove
      </span>
    )}
  </div>
)

export default function SignIn() {
  return (
    <section aria-labelledby='safe-title' className='cloud-section cloud-section--deep'>
      <div className='cloud-container'>
        <h2 id='safe-title' className='cloud-h2'>
          We never see your password
        </h2>
        <div className='cloud-safe'>
          <div className='cloud-text flex max-w-[34rem] flex-col gap-6'>
            <p>
              You sign in on your own PC, by scanning a code with the Steam app. The Cloud gets its
              own sign-in next to the one you already use, and that&apos;s all it gets.
            </p>
            <p>
              It&apos;s stored encrypted on our server in Finland. Every customer&apos;s Cloud runs
              separately, so nobody else&apos;s can reach yours.
            </p>
            <p>
              Done with it? End the Cloud in SGI, or straight from your Steam account. We delete the
              sign-in, and your PC stays signed in.
            </p>
            <p>
              No server is completely safe, and Steam&apos;s rules don&apos;t allow idling. Steam
              hasn&apos;t been banning accounts just for using tools like this, but that risk is
              yours. Our{' '}
              <Link prefetch={false} href='/privacy' className='cloud-link'>
                privacy policy
              </Link>{' '}
              lists everything we store.
            </p>
          </div>
          <div data-ui className='cloud-devices'>
            <p className='mb-5 text-lg font-semibold text-white'>Devices in your Steam account</p>
            <div className='flex flex-col gap-3'>
              <Device name='Steam' text='Your PC' />
              <Device name='Steam Game Idler' text='Your PC' />
              <Device isCloud name='Steam Game Idler (Cloud)' text='Ends when you say so' />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
