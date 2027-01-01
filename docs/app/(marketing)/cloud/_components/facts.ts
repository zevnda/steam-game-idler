import crimsonCircuit from './covers/crimson-circuit.webp'
import emberAndAsh from './covers/ember-and-ash.webp'
import frostbound from './covers/frostbound.webp'
import lastLantern from './covers/last-lantern.webp'
import mossyKingdom from './covers/mossy-kingdom.webp'
import neonDrift from './covers/neon-drift.webp'
import orbitRunners from './covers/orbit-runners.webp'
import pixelHarvest from './covers/pixel-harvest.webp'
import skywardIsles from './covers/skyward-isles.webp'

// The one place for the price and where to buy, used by every button on the page
export const PRICE = 6.99
export const PRICE_TEXT = '$6.99'
export const BUY_HREF = '/pro#tiers'

// The same made-up games as in the demo on the home page. Never real ones, their artwork isn't ours
export const COVERS = {
  neonDrift: { name: 'Neon Drift', src: neonDrift },
  emberAndAsh: { name: 'Ember & Ash', src: emberAndAsh },
  skywardIsles: { name: 'Skyward Isles', src: skywardIsles },
  orbitRunners: { name: 'Orbit Runners', src: orbitRunners },
  lastLantern: { name: 'Last Lantern', src: lastLantern },
  pixelHarvest: { name: 'Pixel Harvest', src: pixelHarvest },
  frostbound: { name: 'Frostbound', src: frostbound },
  mossyKingdom: { name: 'Mossy Kingdom', src: mossyKingdom },
  crimsonCircuit: { name: 'Crimson Circuit', src: crimsonCircuit },
}
export type CoverId = keyof typeof COVERS
