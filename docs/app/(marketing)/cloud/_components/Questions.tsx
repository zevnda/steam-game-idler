'use client'

import { useState } from 'react'
import Link from 'next/link'
import { PlusIcon } from '@/lib/icons'

const QUESTIONS = [
  [
    'Do I still need SGI on my PC?',
    'Yes, to set things up. You add your account there, and choose what runs on the same pages you use today. After that your PC can stay off.',
  ],
  [
    'What happens when I play a game myself?',
    'The Cloud pauses, because Steam only lets one place play at a time. It carries on by itself about a minute after you stop.',
  ],
  ['How many Steam accounts can I add?', 'Up to 5.'],
  [
    'Does it work with Local Sign-in?',
    "No, the Cloud needs Steam Sign-in. Local Sign-in uses the Steam client on your PC, which isn't there when your PC is off.",
  ],
  [
    'I already have PRO. What changes?',
    'Cloud includes everything in Casual and Gamer. You switch your plan, and you never pay for both.',
  ],
  [
    'Can I go back to running it on my PC?',
    'Any time, with one button. Whatever the Cloud was running carries on on your PC, and your lists and settings come along.',
  ],
]

// Opens and closes like the other pages' FAQs, with their classes (`.faq-card` in globals.css)
export default function Questions() {
  const [open, setOpen] = useState<number | null>(0)

  return (
    <section aria-labelledby='questions-title' className='cloud-section cloud-section--deep pt-0!'>
      <div className='cloud-container cloud-questions'>
        <div>
          <h2 id='questions-title' className='cloud-h2'>
            Before you ask
          </h2>
          <p className='cloud-text mt-6 max-w-[22rem]'>
            More answers are in the{' '}
            <Link prefetch={false} href='/docs/features/cloud' className='cloud-link'>
              Cloud docs
            </Link>
            , and real people are on{' '}
            <Link
              prefetch={false}
              href='https://discord.com/invite/5kY2ZbVnZ8'
              target='_blank'
              className='cloud-link'
            >
              our Discord
            </Link>
            .
          </p>
        </div>
        <div className='flex flex-col gap-3'>
          {QUESTIONS.map(([question, answer], i) => {
            const isOpen = open === i
            return (
              <div
                key={question}
                className={`faq-card cloud-question ${isOpen ? 'faq-card--open' : ''}`}
              >
                <h3>
                  <button
                    type='button'
                    aria-controls={`cloud-faq-${i}`}
                    aria-expanded={isOpen}
                    className='faq-card__trigger'
                    onClick={() => setOpen(isOpen ? null : i)}
                  >
                    <span className='flex-1 text-lg font-semibold text-white'>{question}</span>
                    <span aria-hidden className='faq-card__toggle'>
                      <PlusIcon className='h-4 w-4' />
                    </span>
                  </button>
                </h3>
                <div id={`cloud-faq-${i}`} className='faq-card__body' role='region'>
                  <div className='overflow-hidden'>
                    <p className='faq-card__answer'>{answer}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
