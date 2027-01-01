import type { ComponentType } from 'react'
import {
  AchievementArt,
  AutomaticArt,
  CardsArt,
  DeskArt,
  FreeGamesArt,
  IdlingArt,
} from './CloudArt'

const CLOUD: [string, string, ComponentType][] = [
  ['Idling', 'Up to 32 games at once, for as long as you like.', IdlingArt],
  ['Card Farming', 'Game after game, until every card has dropped.', CardsArt],
  ['Achievement Unlocker', 'In your order, with the waiting times you picked.', AchievementArt],
  ['Automatic Idler', 'Put your favorites on the list, and they always run.', AutomaticArt],
  ['Free Games', 'A game is free for a day? It lands in your library.', FreeGamesArt],
]

// The same place as at the top of the page: what's up on the clouds, and the PC on the desk below
export default function WhatRuns() {
  return (
    <section aria-label='What runs where' className='cloud-split'>
      <div className='cloud-container cloud-split__sky'>
        <div className='lg:pt-10'>
          <h2 className='cloud-h2'>Up in the Cloud</h2>
          <p className='cloud-lead mt-6 max-w-[22rem]'>
            Everything that takes hours runs here. You set it up in SGI, on the pages you already
            know.
          </p>
        </div>
        {CLOUD.map(([name, text, Art]) => (
          <div key={name} className='cloud-carrier'>
            <Art />
            <h3 className='cloud-h3'>{name}</h3>
            <p className='mt-2 text-lg leading-normal'>{text}</p>
          </div>
        ))}
      </div>
      <div className='cloud-container cloud-split__desk'>
        <div className='lg:self-center lg:pb-16'>
          <h2 className='cloud-h2'>Down on your PC</h2>
          <p className='mt-6 max-w-[28rem] text-xl leading-normal'>
            Selling items and crafting badges in <b>Inventory Manager</b> is over in minutes, so it
            stays where you are. Your <b>Plugins</b> stay there too, because they run inside SGI.
          </p>
        </div>
        <DeskArt />
      </div>
    </section>
  )
}
