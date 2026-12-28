'use client'

import { useState } from 'react'
import {
  TbAlertTriangle,
  TbArrowsExchange,
  TbCalendarX,
  TbDevices,
  TbKey,
  TbReceipt,
  TbReceiptRefund,
} from 'react-icons/tb'
import FAQItem from '@/app/(marketing)/pro/_components/FAQItem'
import SectionHeading from '@/app/(marketing)/pro/_components/SectionHeading'
import { StaggerGroup, StaggerItem } from '@/app/lib/animations'

const faqItems = [
  {
    icon: TbKey,
    q: 'I purchased PRO but my subscription is not activated?',
    a: "Paste the license key from your confirmation email into Settings → Subscription, then click Activate. If that doesn't work, contact us via the help desk or at contact@steamgameidler.com.",
  },
  {
    icon: TbDevices,
    q: 'How do I transfer my license key to a new device?',
    a: 'A key works on one device at a time. Activate it in Settings → Subscription on the new device and confirm the transfer. The old device loses access the next time it starts. Reinstalling on the same computer needs no transfer.',
  },
  {
    icon: TbCalendarX,
    q: 'How do I cancel my subscription?',
    a: 'Go to Settings → Subscription → Manage Subscription. You keep PRO until the end of your current billing period.',
  },
  {
    icon: TbArrowsExchange,
    q: 'Can I switch between tiers?',
    a: 'Yes. Cancel your current subscription then re-subscribe to your desired tier following the standard subscription process.',
  },
  {
    icon: TbReceipt,
    q: 'Where can I find invoices and receipts?',
    a: "You'll receive an email receipt after subscribing. For full billing history, go to Settings → Subscription → Manage Subscription.",
  },
  {
    icon: TbReceiptRefund,
    q: 'What is the refund policy?',
    a: 'PRO subscriptions are treated as donations and are generally non-refundable. Refunds are considered case by case at contact@steamgameidler.com.',
  },
  {
    icon: TbAlertTriangle,
    q: 'What happens if I file a chargeback?',
    a: "If there's a billing error, contact us at contact@steamgameidler.com and we'll gladly fix it. Filing a chargeback without contacting us first may permanently revoke your access to this app.",
  },
]

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section id='faq' className='py-12 sm:py-16 relative scroll-mt-20'>
      <div className='landing-container'>
        <div className='max-w-3xl mx-auto'>
          <SectionHeading label='FAQ' />

          <StaggerGroup className='space-y-3'>
            {faqItems.map((item, i) => (
              <StaggerItem key={item.q}>
                <FAQItem
                  q={item.q}
                  a={item.a}
                  icon={item.icon}
                  isOpen={openIndex === i}
                  onToggle={() => setOpenIndex(openIndex === i ? null : i)}
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </div>
    </section>
  )
}
