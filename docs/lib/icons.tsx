/* eslint-disable */
// Made from icons/*.svg by `pnpm icons`. Change those instead, see icons/README.md.
import type { ComponentType, ReactNode, SVGProps } from 'react'
import { useId } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'fontSize' | 'ref'> {
  // The size of the text around it if left out. A size in `className` wins over it.
  fontSize?: number | string
}

// For lists of icons
export type AppIcon = ComponentType<IconProps>

const createIcon = (classes: string, draw: (id: string) => ReactNode) => {
  const Icon = ({ fontSize = '1em', className = '', ...props }: IconProps) => {
    // A mask needs an id that's unique on the page
    const id = useId()
    return (
      <svg
        aria-hidden={props['aria-label'] ? undefined : true}
        fill='currentColor'
        height={fontSize}
        viewBox='0 0 24 24'
        width={fontSize}
        {...props}
        className={`sgi-icon ${classes} ${className}`}
      >
        {draw(id)}
      </svg>
    )
  }
  return Icon
}

export const AchievementUnlockerIcon = /* @__PURE__ */ createIcon(
  'sgi-icon--achievement-unlocker',
  () => (
    <>
      <g className='sgi-shackle'>
        <path
          className='sgi-back'
          d='M7.2 11V7.3a4.7 4.7 0 0 1 9-1.9'
          fill='none'
          stroke='currentColor'
          strokeWidth='2.7'
          strokeLinecap='round'
        />
      </g>
      <path
        d='M6.8 10h10.4a3.4 3.4 0 0 1 3.4 3.4v5.2a3.4 3.4 0 0 1 -3.4 3.4h-10.4a3.4 3.4 0 0 1 -3.4 -3.4v-5.2a3.4 3.4 0 0 1 3.4 -3.4ZM12 12.3L13.12 14.66L15.71 14.99L13.81 16.79L14.29 19.36L12 18.1L9.71 19.36L10.19 16.79L8.29 14.99L10.88 14.66Z'
        fillRule='evenodd'
      />
    </>
  ),
)

export const AdsIcon = /* @__PURE__ */ createIcon('sgi-icon--ads sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M6.2 15.5 8.6 8.5 11 15.5M7 13.3h3.2'
          fill='none'
          strokeWidth='1.9'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path
          d='M13.8 8.5v7h1.4a3.5 3.5 0 0 0 0-7Z'
          fill='none'
          strokeWidth='1.9'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M5.5 4.5h13a4 4 0 0 1 4 4v7a4 4 0 0 1 -4 4h-13a4 4 0 0 1 -4 -4v-7a4 4 0 0 1 4 -4Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const AmexIcon = /* @__PURE__ */ createIcon('sgi-icon--amex sgi-hop', () => (
  <path d='M16.015 14.378c0-.32-.135-.496-.344-.622-.21-.12-.464-.135-.81-.135h-1.543v2.82h.675v-1.027h.72c.24 0 .39.024.478.125.12.13.104.38.104.55v.35h.66v-.555c-.002-.25-.017-.376-.108-.516-.06-.08-.18-.18-.33-.234l.02-.008c.18-.072.48-.297.48-.747zm-.87.407l-.028-.002c-.09.053-.195.058-.33.058h-.81v-.63h.824c.12 0 .24 0 .33.05.098.048.156.147.15.255 0 .12-.045.215-.134.27zM20.297 15.837H19v.6h1.304c.676 0 1.05-.278 1.05-.884 0-.28-.066-.448-.187-.582-.153-.133-.392-.193-.73-.207l-.376-.015c-.104 0-.18 0-.255-.03-.09-.03-.15-.105-.15-.21 0-.09.017-.166.09-.21.083-.046.177-.066.272-.06h1.23v-.602h-1.35c-.704 0-.958.437-.958.84 0 .9.776.855 1.407.87.104 0 .18.015.225.06.046.03.082.106.082.18 0 .077-.035.15-.08.18-.06.053-.15.07-.277.07zM0 0v10.096L.81 8.22h1.75l.225.464V8.22h2.043l.45 1.02.437-1.013h6.502c.295 0 .56.057.756.236v-.23h1.787v.23c.307-.17.686-.23 1.12-.23h2.606l.24.466v-.466h1.918l.254.465v-.466h1.858v3.948H20.87l-.36-.6v.585h-2.353l-.256-.63h-.583l-.27.614h-1.213c-.48 0-.84-.104-1.08-.24v.24h-2.89v-.884c0-.12-.03-.12-.105-.135h-.105v1.036H6.067v-.48l-.21.48H4.69l-.202-.48v.465H2.235l-.256-.624H1.4l-.256.624H0V24h23.786v-7.108c-.27.135-.613.18-.973.18H21.09v-.255c-.21.165-.57.255-.914.255H14.71v-.9c0-.12-.018-.12-.12-.12h-.075v1.022h-1.8v-1.066c-.298.136-.643.15-.928.136h-.214v.915h-2.18l-.54-.617-.57.6H4.742v-3.93h3.61l.518.602.554-.6h2.412c.28 0 .74.03.942.225v-.24h2.177c.202 0 .644.045.903.225v-.24h3.265v.24c.163-.164.508-.24.803-.24h1.89v.24c.194-.15.464-.24.84-.24h1.176V0H0zM21.156 14.955c.004.005.006.012.01.016.01.01.024.01.032.02l-.042-.035zM23.828 13.082h.065v.555h-.065zM23.865 15.03v-.005c-.03-.025-.046-.048-.075-.07-.15-.153-.39-.215-.764-.225l-.36-.012c-.12 0-.194-.007-.27-.03-.09-.03-.15-.105-.15-.21 0-.09.03-.16.09-.204.076-.045.15-.05.27-.05h1.223v-.588h-1.283c-.69 0-.96.437-.96.84 0 .9.78.855 1.41.87.104 0 .18.015.224.06.046.03.076.106.076.18 0 .07-.034.138-.09.18-.045.056-.136.07-.27.07h-1.288v.605h1.287c.42 0 .734-.118.9-.36h.03c.09-.134.135-.3.135-.523 0-.24-.045-.39-.135-.526zM18.597 14.208v-.583h-2.235V16.458h2.235v-.585h-1.57v-.57h1.533v-.584h-1.532v-.51M13.51 8.787h.685V11.6h-.684zM13.126 9.543l-.007.006c0-.314-.13-.5-.34-.624-.217-.125-.47-.135-.81-.135H10.43v2.82h.674v-1.034h.72c.24 0 .39.03.487.12.122.136.107.378.107.548v.354h.677v-.553c0-.25-.016-.375-.11-.516-.09-.107-.202-.19-.33-.237.172-.07.472-.3.472-.75zm-.855.396h-.015c-.09.054-.195.056-.33.056H11.1v-.623h.825c.12 0 .24.004.33.05.09.04.15.128.15.25s-.047.22-.134.266zM15.92 9.373h.632v-.6h-.644c-.464 0-.804.105-1.02.33-.286.3-.362.69-.362 1.11 0 .512.123.833.36 1.074.232.238.645.31.97.31h.78l.255-.627h1.39l.262.627h1.36v-2.11l1.272 2.11h.95l.002.002V8.786h-.684v1.963l-1.18-1.96h-1.02V11.4L18.11 8.744h-1.004l-.943 2.22h-.3c-.177 0-.362-.03-.468-.134-.125-.15-.186-.36-.186-.662 0-.285.08-.51.194-.63.133-.135.272-.165.516-.165zm1.668-.108l.464 1.118v.002h-.93l.466-1.12zM2.38 10.97l.254.628H4V9.393l.972 2.205h.584l.973-2.202.015 2.202h.69v-2.81H6.118l-.807 1.904-.876-1.905H3.343v2.663L2.205 8.787h-.997L.01 11.597h.72l.26-.626h1.39zm-.688-1.705l.46 1.118-.003.002h-.915l.457-1.12zM11.856 13.62H9.714l-.85.923-.825-.922H5.346v2.82H8l.855-.932.824.93h1.302v-.94h.838c.6 0 1.17-.164 1.17-.945l-.006-.003c0-.78-.598-.93-1.128-.93zM7.67 15.853l-.014-.002H6.02v-.557h1.47v-.574H6.02v-.51H7.7l.733.82-.764.824zm2.642.33l-1.03-1.147 1.03-1.108v2.253zm1.553-1.258h-.885v-.717h.885c.24 0 .42.098.42.344 0 .243-.15.372-.42.372zM9.967 9.373v-.586H7.73V11.6h2.237v-.58H8.4v-.564h1.527V9.88H8.4v-.507' />
))

export const AppleIcon = /* @__PURE__ */ createIcon('sgi-icon--apple sgi-hop', () => (
  <path d='M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701' />
))

export const ApplePayIcon = /* @__PURE__ */ createIcon('sgi-icon--apple-pay sgi-hop', () => (
  <path d='M2.15 4.318a42.16 42.16 0 0 0-.454.003c-.15.005-.303.013-.452.04a1.44 1.44 0 0 0-1.06.772c-.07.138-.114.278-.14.43-.028.148-.037.3-.04.45A10.2 10.2 0 0 0 0 6.222v11.557c0 .07.002.138.003.207.004.15.013.303.04.452.027.15.072.291.142.429a1.436 1.436 0 0 0 .63.63c.138.07.278.115.43.142.148.027.3.036.45.04l.208.003h20.194l.207-.003c.15-.004.303-.013.452-.04.15-.027.291-.071.428-.141a1.432 1.432 0 0 0 .631-.631c.07-.138.115-.278.141-.43.027-.148.036-.3.04-.45.002-.07.003-.138.003-.208l.001-.246V6.221c0-.07-.002-.138-.004-.207a2.995 2.995 0 0 0-.04-.452 1.446 1.446 0 0 0-1.2-1.201 3.022 3.022 0 0 0-.452-.04 10.448 10.448 0 0 0-.453-.003zm0 .512h19.942c.066 0 .131.002.197.003.115.004.25.01.375.032.109.02.2.05.287.094a.927.927 0 0 1 .407.407.997.997 0 0 1 .094.288c.022.123.028.258.031.374.002.065.003.13.003.197v11.552c0 .065 0 .13-.003.196-.003.115-.009.25-.032.375a.927.927 0 0 1-.5.693 1.002 1.002 0 0 1-.286.094 2.598 2.598 0 0 1-.373.032l-.2.003H1.906c-.066 0-.133-.002-.196-.003a2.61 2.61 0 0 1-.375-.032c-.109-.02-.2-.05-.288-.094a.918.918 0 0 1-.406-.407 1.006 1.006 0 0 1-.094-.288 2.531 2.531 0 0 1-.032-.373 9.588 9.588 0 0 1-.002-.197V6.224c0-.065 0-.131.002-.197.004-.114.01-.248.032-.375.02-.108.05-.199.094-.287a.925.925 0 0 1 .407-.406 1.03 1.03 0 0 1 .287-.094c.125-.022.26-.029.375-.032.065-.002.131-.002.196-.003zm4.71 3.7c-.3.016-.668.199-.88.456-.191.22-.36.58-.316.918.338.03.675-.169.888-.418.205-.258.345-.603.308-.955zm2.207.42v5.493h.852v-1.877h1.18c1.078 0 1.835-.739 1.835-1.812 0-1.07-.742-1.805-1.808-1.805zm.852.719h.982c.739 0 1.161.396 1.161 1.089 0 .692-.422 1.092-1.164 1.092h-.979zm-3.154.3c-.45.01-.83.28-1.05.28-.235 0-.593-.264-.981-.257a1.446 1.446 0 0 0-1.23.747c-.527.908-.139 2.255.374 2.995.249.366.549.769.944.754.373-.014.52-.242.973-.242.454 0 .586.242.98.235.41-.007.667-.366.915-.733.286-.417.403-.82.41-.841-.007-.008-.79-.308-.797-1.209-.008-.754.615-1.113.644-1.135-.352-.52-.9-.578-1.09-.593a1.123 1.123 0 0 0-.092-.002zm8.204.397c-.99 0-1.606.533-1.652 1.256h.777c.072-.358.369-.586.845-.586.502 0 .803.266.803.711v.309l-1.097.064c-.951.054-1.488.484-1.488 1.184 0 .72.548 1.207 1.332 1.207.526 0 1.032-.281 1.264-.727h.019v.659h.788v-2.76c0-.803-.62-1.317-1.591-1.317zm1.94.072l1.446 4.009c0 .003-.073.24-.073.247-.125.41-.33.571-.711.571-.069 0-.206 0-.267-.015v.666c.06.011.267.019.335.019.83 0 1.226-.312 1.568-1.283l1.5-4.214h-.868l-1.012 3.259h-.015l-1.013-3.26zm-1.167 2.189v.316c0 .521-.45.917-1.024.917-.442 0-.731-.228-.731-.579 0-.342.278-.56.769-.593z' />
))

export const ArchiveIcon = /* @__PURE__ */ createIcon('sgi-icon--archive', () => (
  <>
    <path
      className='sgi-back'
      d='M3.5 10h17v7.5a3.5 3.5 0 0 1-3.5 3.5H7a3.5 3.5 0 0 1-3.5-3.5ZM9.5 12.5a1.2 1.2 0 0 0 0 2.4h5a1.2 1.2 0 0 0 0-2.4Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-lid'
      d='M3.9 3.5h16.2a1.9 1.9 0 0 1 1.9 1.9v1.4a1.9 1.9 0 0 1 -1.9 1.9h-16.2a1.9 1.9 0 0 1 -1.9 -1.9v-1.4a1.9 1.9 0 0 1 1.9 -1.9Z'
      fillRule='evenodd'
    />
  </>
))

export const ArrowDownIcon = /* @__PURE__ */ createIcon('sgi-icon--arrow-down', () => (
  <path
    d='M12 4v15M5.5 13 12 19.5 18.5 13'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.9'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ArrowLeftIcon = /* @__PURE__ */ createIcon('sgi-icon--arrow-left', () => (
  <path
    d='M20 12H5M11 5.5 4.5 12l6.5 6.5'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.9'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ArrowRightIcon = /* @__PURE__ */ createIcon('sgi-icon--arrow-right', () => (
  <path
    d='M4 12h15M13 5.5 19.5 12 13 18.5'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.9'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ArrowUpIcon = /* @__PURE__ */ createIcon('sgi-icon--arrow-up', () => (
  <path
    d='M12 20V5M5.5 11 12 4.5 18.5 11'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.9'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ArrowUpRightIcon = /* @__PURE__ */ createIcon('sgi-icon--arrow-up-right', () => (
  <>
    <g className='sgi-nudge'>
      <path
        d='M7 17 17 7M8.5 6.5H17.5v9'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.9'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const AutoIdleIcon = /* @__PURE__ */ createIcon('sgi-icon--auto-idle sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M6 5.5h12c0 3.3-1.6 5-3.7 6.5 2.1 1.5 3.7 3.2 3.7 6.5H6c0-3.3 1.6-5 3.7-6.5C7.6 10.5 6 8.8 6 5.5Z'
      fillRule='evenodd'
    />
    <path
      d='M5.6 2h12.8a1.6 1.6 0 0 1 1.6 1.6v0a1.6 1.6 0 0 1 -1.6 1.6h-12.8a1.6 1.6 0 0 1 -1.6 -1.6v0a1.6 1.6 0 0 1 1.6 -1.6Z'
      fillRule='evenodd'
    />
    <path
      d='M5.6 18.8h12.8a1.6 1.6 0 0 1 1.6 1.6v0a1.6 1.6 0 0 1 -1.6 1.6h-12.8a1.6 1.6 0 0 1 -1.6 -1.6v0a1.6 1.6 0 0 1 1.6 -1.6Z'
      fillRule='evenodd'
    />
    <path
      d='M8.7 8.4h6.6c-.6.9-1.5 1.6-2.5 2.3-.5.3-1.1.3-1.6 0-1-.7-1.9-1.4-2.5-2.3ZM12 13.2c2 1.1 3.5 2.3 3.9 4.2H8.1c.4-1.9 1.9-3.1 3.9-4.2Z'
      fillRule='evenodd'
    />
  </>
))

export const BadgeIcon = /* @__PURE__ */ createIcon('sgi-icon--badge sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M10.2 1.6a3.6 3.6 0 0 1 3.6 0l6 3.5a3.6 3.6 0 0 1 1.8 3.1v7.6c0 1.3-.7 2.5-1.8 3.1l-6 3.5a3.6 3.6 0 0 1-3.6 0l-6-3.5a3.6 3.6 0 0 1-1.8-3.1V8.2c0-1.3.7-2.5 1.8-3.1Z'
      fillRule='evenodd'
    />
    <path
      d='M12 6.3L13.65 10.03L17.71 10.45L14.66 13.17L15.53 17.15L12 15.1L8.47 17.15L9.34 13.17L6.29 10.45L10.35 10.03Z'
      fillRule='evenodd'
    />
  </>
))

export const BanIcon = /* @__PURE__ */ createIcon('sgi-icon--ban sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M2.5 12a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0 -19 0Z'
      fillRule='evenodd'
    />
    <path
      d='M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM6.2 6.2 17.8 17.8'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const BellIcon = /* @__PURE__ */ createIcon('sgi-icon--bell', () => (
  <>
    <g className='sgi-ring'>
      <path
        d='M12 2.5c.9 0 1.6.6 1.7 1.5 2.9.8 4.8 3.2 4.8 6.3v2.6c0 .7.2 1.3.6 1.9l.9 1.3c.7 1-.1 2.4-1.3 2.4H5.3c-1.2 0-2-1.4-1.3-2.4l.9-1.3c.4-.6.6-1.2.6-1.9v-2.6c0-3.1 1.9-5.5 4.8-6.3.1-.9.8-1.5 1.7-1.5Z'
        fillRule='evenodd'
      />
      <path className='sgi-back' d='M8.7 19.7h6.6a3.3 3.3 0 0 1-6.6 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const BellOffIcon = /* @__PURE__ */ createIcon('sgi-icon--bell-off sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M3 2.5 21.5 21'
          fill='none'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M12 2.5c.9 0 1.6.6 1.7 1.5 2.9.8 4.8 3.2 4.8 6.3v2.6c0 .7.2 1.3.6 1.9l.9 1.3c.7 1-.1 2.4-1.3 2.4H5.3c-1.2 0-2-1.4-1.3-2.4l.9-1.3c.4-.6.6-1.2.6-1.9v-2.6c0-3.1 1.9-5.5 4.8-6.3.1-.9.8-1.5 1.7-1.5Z'
        fillRule='evenodd'
      />
      <path className='sgi-back' d='M8.7 19.7h6.6a3.3 3.3 0 0 1-6.6 0Z' fillRule='evenodd' />
    </g>
    <path
      d='M4.2 5 19.5 20.3'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const BoltIcon = /* @__PURE__ */ createIcon('sgi-icon--bolt sgi-rumble', () => (
  <path
    d='M13.5 1.9 4.3 12.6c-.8.9-.2 2.4 1.1 2.4h4.3l-1.3 6c-.3 1.4 1.4 2.3 2.3 1.2l9-10.7c.8-.9.1-2.4-1.1-2.4h-4.2l1.4-6C16.1 1.7 14.5.8 13.5 1.9Z'
    fillRule='evenodd'
  />
))

export const BookIcon = /* @__PURE__ */ createIcon('sgi-icon--book sgi-hop', () => (
  <>
    <path
      d='M11.1 6.2C9.3 4.6 6.7 3.9 3.7 4 2.7 4 2 4.7 2 5.7v11c0 .9.7 1.6 1.6 1.6 3 0 5.5.6 7.5 2.2Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M12.9 6.2c1.8-1.6 4.4-2.3 7.4-2.2 1 0 1.7.7 1.7 1.7v11c0 .9-.7 1.6-1.6 1.6-3 0-5.5.6-7.5 2.2Z'
      fillRule='evenodd'
    />
  </>
))

export const BrushIcon = /* @__PURE__ */ createIcon('sgi-icon--brush sgi-swing', () => (
  <>
    <path
      className='sgi-back'
      d='M20.8 3.2c1 1 .9 2.5 0 3.6l-6.9 7.7-4.4-4.4 7.7-6.9c1.1-.9 2.6-1 3.6 0Z'
      fillRule='evenodd'
    />
    <path
      d='M8.2 11.5l4.3 4.3c.4 3.8-2 6.2-6 6.2-2 0-3.5-.4-4.5-1-.7-.4-.5-1.4.3-1.5 1.5-.2 1.9-1 2-2.5.1-2.9 1.4-4.9 3.9-5.5Z'
      fillRule='evenodd'
    />
  </>
))

export const BugIcon = /* @__PURE__ */ createIcon('sgi-icon--bug sgi-rumble', id => (
  <>
    <path
      className='sgi-back'
      d='M6 10 3 8M6 14H2.5M6.5 18 3.5 20.5M18 10l3-2M18 14h3.5M17.5 18l3 2.5M9 5.5 7.5 3M15 5.5 16.5 3'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M12 11.5v10'
          fill='none'
          strokeWidth='1.8'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M12 9.5h5.2c.6 1 .9 2.2.9 3.5v2.5c0 3.4-2.7 6-6.1 6s-6.1-2.6-6.1-6V13c0-1.3.3-2.5.9-3.5Z'
        fillRule='evenodd'
      />
    </g>
    <path d='M7.7 8.1a4.5 4.5 0 0 1 8.6 0Z' fillRule='evenodd' />
  </>
))

export const BulbIcon = /* @__PURE__ */ createIcon('sgi-icon--bulb sgi-hop', () => (
  <>
    <path
      d='M12 1.8a7.7 7.7 0 0 0-4.6 13.9c.7.5 1.1 1.3 1.1 2.1h7c0-.8.4-1.6 1.1-2.1A7.7 7.7 0 0 0 12 1.8ZM8.7 6.9A4.6 4.6 0 0 1 12 5.2a1 1 0 0 1 0 2c-.8 0-1.3.3-1.7.8a1 1 0 1 1-1.6-1.1Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M10 19.2h4a1.5 1.5 0 0 1 1.5 1.5v0.3a1.5 1.5 0 0 1 -1.5 1.5h-4a1.5 1.5 0 0 1 -1.5 -1.5v-0.3a1.5 1.5 0 0 1 1.5 -1.5Z'
      fillRule='evenodd'
    />
  </>
))

export const CalendarIcon = /* @__PURE__ */ createIcon('sgi-icon--calendar sgi-hop', () => (
  <>
    <path
      d='M7 1.8c.8 0 1.4.6 1.4 1.4V4h7.2v-.8a1.4 1.4 0 0 1 2.8 0V4h.1A3.5 3.5 0 0 1 22 7.5V9H2V7.5A3.5 3.5 0 0 1 5.5 4h.1v-.8c0-.8.6-1.4 1.4-1.4Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M2 10.7h20v7.8a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 18.5ZM6.2 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0ZM10.7 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0ZM15.2 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0ZM6.2 18.2a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0ZM10.7 18.2a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0ZM15.2 18.2a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0Z'
      fillRule='evenodd'
    />
  </>
))

export const CalendarXIcon = /* @__PURE__ */ createIcon('sgi-icon--calendar-x sgi-hop', id => (
  <>
    <path
      d='M7 1.8c.8 0 1.4.6 1.4 1.4V4h7.2v-.8a1.4 1.4 0 0 1 2.8 0V4h.1A3.5 3.5 0 0 1 22 7.5V9H2V7.5A3.5 3.5 0 0 1 5.5 4h.1v-.8c0-.8.6-1.4 1.4-1.4Z'
      fillRule='evenodd'
    />
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M9.3 13.8 14.7 19.2M14.7 13.8 9.3 19.2'
          fill='none'
          strokeWidth='2.4'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M2 10.7h20v7.8a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 18.5Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const CardFarmingIcon = /* @__PURE__ */ createIcon('sgi-icon--card-farming', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <path
        d='M11.1 4.7h7a2.5 2.5 0 0 1 2.5 2.5v11.6a2.5 2.5 0 0 1 -2.5 2.5h-7a2.5 2.5 0 0 1 -2.5 -2.5v-11.6a2.5 2.5 0 0 1 2.5 -2.5Z'
        fillRule='evenodd'
        transform='rotate(9 14.5 13)'
        fill='#000'
        stroke='#000'
        strokeWidth='2.8'
      />
    </mask>
    <g mask={`url(#${id})`}>
      <g className='sgi-fan-back'>
        <path
          className='sgi-back'
          d='M5.6 4.3h6.2a2.4 2.4 0 0 1 2.4 2.4v10.6a2.4 2.4 0 0 1 -2.4 2.4h-6.2a2.4 2.4 0 0 1 -2.4 -2.4v-10.6a2.4 2.4 0 0 1 2.4 -2.4Z'
          fillRule='evenodd'
          transform='rotate(-13 8.7 12)'
        />
      </g>
    </g>
    <g className='sgi-fan-front'>
      <g transform='rotate(9 14.5 13)'>
        <path
          d='M11.1 4.7h7a2.5 2.5 0 0 1 2.5 2.5v11.6a2.5 2.5 0 0 1 -2.5 2.5h-7a2.5 2.5 0 0 1 -2.5 -2.5v-11.6a2.5 2.5 0 0 1 2.5 -2.5ZM13.8 17.5v-2.9c-2.3.1-3.8-1.3-3.8-3.7 0-.4.2-.6.6-.6 1.7 0 3 .7 3.6 2 .5-2 2-3.2 4.2-3.2.4 0 .6.2.6.6 0 2.7-1.4 4.4-3.6 4.7v3.1a.8.8 0 0 1-1.6 0Z'
          fillRule='evenodd'
        />
      </g>
    </g>
  </>
))

export const CartXIcon = /* @__PURE__ */ createIcon('sgi-icon--cart-x sgi-nudge', () => (
  <>
    <path
      className='sgi-back'
      d='M5.7 6h15.1c1 0 1.7.9 1.5 1.9l-1.2 5.6a2.5 2.5 0 0 1-2.4 2H8.2a2.5 2.5 0 0 1-2.4-2L4 5.3H2.7a1.35 1.35 0 0 1 0-2.7h2.4c.6 0 1.2.4 1.3 1Z'
      fillRule='evenodd'
    />
    <path d='M7 19.3a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z' fillRule='evenodd' />
    <path d='M15.5 19.3a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z' fillRule='evenodd' />
    <path
      d='M11 8.3 16 13M16 8.3 11 13'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ChangesIcon = /* @__PURE__ */ createIcon('sgi-icon--changes sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M12.5 6h8M12.5 12h8M12.5 18h8'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M3 6.2 4.8 8 8.5 4M3 17 4.8 18.8 8.5 14.8'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const CheckIcon = /* @__PURE__ */ createIcon('sgi-icon--check', () => (
  <path
    d='M4.5 12.8 9.7 18 19.5 7'
    fill='none'
    stroke='currentColor'
    strokeWidth='3.2'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ChecksIcon = /* @__PURE__ */ createIcon('sgi-icon--checks', () => (
  <>
    <path
      className='sgi-back'
      d='M9.5 16.8 10.8 18 20.8 7'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M2.5 12.5 7.7 17.7 16 8'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ChevronDownIcon = /* @__PURE__ */ createIcon('sgi-icon--chevron-down', () => (
  <path
    d='M5.5 9 12 15.5 18.5 9'
    fill='none'
    stroke='currentColor'
    strokeWidth='3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ChevronLeftIcon = /* @__PURE__ */ createIcon('sgi-icon--chevron-left', () => (
  <path
    d='M15 5.5 8.5 12 15 18.5'
    fill='none'
    stroke='currentColor'
    strokeWidth='3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ChevronRightIcon = /* @__PURE__ */ createIcon('sgi-icon--chevron-right', () => (
  <path
    d='M9 5.5 15.5 12 9 18.5'
    fill='none'
    stroke='currentColor'
    strokeWidth='3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ChevronUpIcon = /* @__PURE__ */ createIcon('sgi-icon--chevron-up', () => (
  <path
    d='M5.5 15 12 8.5 18.5 15'
    fill='none'
    stroke='currentColor'
    strokeWidth='3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const ClockIcon = /* @__PURE__ */ createIcon('sgi-icon--clock', () => (
  <>
    <path className='sgi-back' d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    <path
      className='sgi-hands'
      d='M12 6.5V12l3.8 2.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const CloudIcon = /* @__PURE__ */ createIcon('sgi-icon--cloud', () => (
  <>
    <path
      className='sgi-back'
      d='M9.2 5.2a5.6 5.6 0 0 1 10 2.2 4.6 4.6 0 0 1 2.3 8.1A6.6 6.6 0 0 0 16 11a7.4 7.4 0 0 0-9.5-3.3 6 6 0 0 1 2.7-2.5Z'
    />
    <path d='M6.4 20a4.9 4.9 0 0 1-.8-9.7 5.9 5.9 0 0 1 11.2 1.5h.3a4.1 4.1 0 0 1 0 8.2Z' />
  </>
))

export const CloudOffIcon = /* @__PURE__ */ createIcon('sgi-icon--cloud-off sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M3 2.5 21.5 21'
          fill='none'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M6.7 19.2a5.2 5.2 0 0 1-.9-10.3 6.7 6.7 0 0 1 12.7 1.8 4.3 4.3 0 0 1-.1 8.5Z'
      />
    </g>
    <path
      d='M4.2 5 19.5 20.3'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const CodeIcon = /* @__PURE__ */ createIcon('sgi-icon--code sgi-hop', () => (
  <>
    <path
      d='M7.5 6.5 2.5 12l5 5.5M16.5 6.5l5 5.5-5 5.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M13.8 4.5 10.2 19.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const CoinIcon = /* @__PURE__ */ createIcon('sgi-icon--coin sgi-hop', () => (
  <>
    <path className='sgi-back' d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    <path
      d='M15.5 8.6c-.6-1-1.9-1.6-3.5-1.6-2 0-3.5 1-3.5 2.5 0 3.5 7.2 1.5 7.2 5 0 1.5-1.6 2.5-3.7 2.5-1.7 0-3.1-.7-3.7-1.8M12 5v2M12 17v2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ConnectIcon = /* @__PURE__ */ createIcon('sgi-icon--connect sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M9 2.5v5M15 2.5v5M12 18.5v3.7'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M6.5 7.5h11c.8 0 1.5.7 1.5 1.5v2.5a7 7 0 0 1-14 0V9c0-.8.7-1.5 1.5-1.5Z'
      fillRule='evenodd'
    />
  </>
))

export const CopyIcon = /* @__PURE__ */ createIcon('sgi-icon--copy sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M10.5 6.3h7.3a4.2 4.2 0 0 1 4.2 4.2v7.3a4.2 4.2 0 0 1 -4.2 4.2h-7.3a4.2 4.2 0 0 1 -4.2 -4.2v-7.3a4.2 4.2 0 0 1 4.2 -4.2Z'
          strokeWidth='0'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M5.5 2h7a3.5 3.5 0 0 1 3.5 3.5v7a3.5 3.5 0 0 1 -3.5 3.5h-7a3.5 3.5 0 0 1 -3.5 -3.5v-7a3.5 3.5 0 0 1 3.5 -3.5Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M11.5 8h7a3.5 3.5 0 0 1 3.5 3.5v7a3.5 3.5 0 0 1 -3.5 3.5h-7a3.5 3.5 0 0 1 -3.5 -3.5v-7a3.5 3.5 0 0 1 3.5 -3.5Z'
      fillRule='evenodd'
    />
  </>
))

export const CreditCardIcon = /* @__PURE__ */ createIcon('sgi-icon--credit-card sgi-tilt', () => (
  <>
    <path
      className='sgi-back'
      d='M1.5 11h21v5.5A3.5 3.5 0 0 1 19 20H5a3.5 3.5 0 0 1-3.5-3.5ZM5.7 14.2a1.15 1.15 0 0 0 0 2.3h3.8a1.15 1.15 0 0 0 0-2.3Z'
      fillRule='evenodd'
    />
    <path d='M5 4h14a3.5 3.5 0 0 1 3.5 3.5V9h-21V7.5A3.5 3.5 0 0 1 5 4Z' fillRule='evenodd' />
  </>
))

export const CrownIcon = /* @__PURE__ */ createIcon('sgi-icon--crown sgi-hop', () => (
  <>
    <path
      d='M2.2 7.7c-.2-1.2 1.2-2 2.1-1.2l3.5 3 3-5.5a1.4 1.4 0 0 1 2.4 0l3 5.5 3.5-3c.9-.8 2.3 0 2.1 1.2l-1.5 8.8H3.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M5.1 18.2h13.8a1.6 1.6 0 0 1 1.6 1.6v0.3a1.6 1.6 0 0 1 -1.6 1.6h-13.8a1.6 1.6 0 0 1 -1.6 -1.6v-0.3a1.6 1.6 0 0 1 1.6 -1.6Z'
      fillRule='evenodd'
    />
  </>
))

export const DailyIcon = /* @__PURE__ */ createIcon('sgi-icon--daily', id => (
  <>
    <path
      d='M7 1.8c.8 0 1.4.6 1.4 1.4V4h7.2v-.8a1.4 1.4 0 0 1 2.8 0V4h.1A3.5 3.5 0 0 1 22 7.5V9H2V7.5A3.5 3.5 0 0 1 5.5 4h.1v-.8c0-.8.6-1.4 1.4-1.4Z'
      fillRule='evenodd'
    />
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path d='M10.1 16.7a6.4 6.4 0 1 0 12.8 0a6.4 6.4 0 1 0 -12.8 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M2 10.7h20v7.8a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 18.5Z'
        fillRule='evenodd'
      />
    </g>
    <g className='sgi-spin'>
      <path
        d='M20 15.2a3.9 3.9 0 0 0-7.2.2M13 18.2a3.9 3.9 0 0 0 7.2-.2M20.8 12.8v2.8H18M12.2 20.6v-2.8H15'
        fill='none'
        stroke='currentColor'
        strokeWidth='1.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const DatabaseIcon = /* @__PURE__ */ createIcon('sgi-icon--database sgi-hop', () => (
  <>
    <path
      d='M12 2c5 0 8.7 1.5 8.7 3.7S17 9.4 12 9.4 3.3 7.9 3.3 5.7 7 2 12 2Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M3.3 9c1.9 1.5 5.1 2.3 8.7 2.3s6.8-.8 8.7-2.3v3.7c0 2.2-3.7 3.7-8.7 3.7s-8.7-1.5-8.7-3.7Z'
      fillRule='evenodd'
    />
    <path
      d='M3.3 16c1.9 1.5 5.1 2.3 8.7 2.3s6.8-.8 8.7-2.3v2.3C20.7 20.5 17 22 12 22s-8.7-1.5-8.7-3.7Z'
      fillRule='evenodd'
    />
  </>
))

export const DevicesIcon = /* @__PURE__ */ createIcon('sgi-icon--devices sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M16.2 8h3.3a4 4 0 0 1 4 4v7.5a4 4 0 0 1 -4 4h-3.3a4 4 0 0 1 -4 -4v-7.5a4 4 0 0 1 4 -4Z'
          strokeWidth='0'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M4.5 3h14A3 3 0 0 1 21.5 6v8.5a3 3 0 0 1-3 3H2.9c-.8 0-1.4-.7-1.4-1.4V6a3 3 0 0 1 3-3Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M16.5 9.8h3a2.5 2.5 0 0 1 2.5 2.5v7.2a2.5 2.5 0 0 1 -2.5 2.5h-3a2.5 2.5 0 0 1 -2.5 -2.5v-7.2a2.5 2.5 0 0 1 2.5 -2.5ZM16.9 19.2a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0Z'
      fillRule='evenodd'
    />
  </>
))

export const DiceIcon = /* @__PURE__ */ createIcon('sgi-icon--dice sgi-rumble', () => (
  <path
    d='M7.5 2.5h9a5 5 0 0 1 5 5v9a5 5 0 0 1 -5 5h-9a5 5 0 0 1 -5 -5v-9a5 5 0 0 1 5 -5ZM6.05 7.8a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0 -3.5 0ZM14.45 7.8a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0 -3.5 0ZM10.25 12a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0 -3.5 0ZM6.05 16.2a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0 -3.5 0ZM14.45 16.2a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0 -3.5 0Z'
    fillRule='evenodd'
  />
))

export const DiscordIcon = /* @__PURE__ */ createIcon('sgi-icon--discord sgi-hop', () => (
  <path d='M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z' />
))

export const DocumentIcon = /* @__PURE__ */ createIcon('sgi-icon--document sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M8.3 13h7.4M8.3 17.2h4.7'
          fill='none'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M7 1.8h5.5V7a2.5 2.5 0 0 0 2.5 2.5h5.2v9.2a3.5 3.5 0 0 1-3.5 3.5H7a3.5 3.5 0 0 1-3.5-3.5V5.3A3.5 3.5 0 0 1 7 1.8Z'
        fillRule='evenodd'
      />
    </g>
    <path
      className='sgi-back'
      d='M14.3 2.3 19.7 7.7H15.5a1.2 1.2 0 0 1-1.2-1.2Z'
      fillRule='evenodd'
    />
  </>
))

export const DotsIcon = /* @__PURE__ */ createIcon('sgi-icon--dots', () => (
  <>
    <path d='M9.9 5a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z' fillRule='evenodd' />
    <path d='M9.9 12a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z' fillRule='evenodd' />
    <path d='M9.9 19a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z' fillRule='evenodd' />
  </>
))

export const DownloadIcon = /* @__PURE__ */ createIcon('sgi-icon--download', () => (
  <>
    <path
      className='sgi-back'
      d='M4 16v1.5A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5V16'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <g className='sgi-drop'>
      <path
        d='M12 3v12M6.5 10 12 15.5 17.5 10'
        fill='none'
        stroke='currentColor'
        strokeWidth='3'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const EmojiIcon = /* @__PURE__ */ createIcon('sgi-icon--emoji sgi-rumble', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path d='M7 9.7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' strokeWidth='0' />
        <path d='M14 9.7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' strokeWidth='0' />
        <path
          d='M7.7 14.2c1 1.7 2.5 2.6 4.3 2.6s3.3-.9 4.3-2.6'
          fill='none'
          strokeWidth='2.2'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const EmojiPlusIcon = /* @__PURE__ */ createIcon('sgi-icon--emoji-plus sgi-rumble', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M7 10.2a1.45 1.45 0 1 0 2.9 0a1.45 1.45 0 1 0-2.9 0ZM13.1 10.2a1.45 1.45 0 1 0 2.9 0a1.45 1.45 0 1 0-2.9 0Z'
          strokeWidth='0'
        />
        <path
          d='M7.6 14.4c.9 1.5 2.2 2.2 3.9 2.2 1.1 0 2-.3 2.8-.9'
          fill='none'
          strokeWidth='2.1'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path
          d='M18.8 14.8v7M15.3 18.3h7'
          fill='none'
          strokeWidth='5.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M1.8 12a9.7 9.7 0 1 0 19.4 0a9.7 9.7 0 1 0 -19.4 0Z' fillRule='evenodd' />
    </g>
    <path
      className='sgi-back'
      d='M18.8 15v6.6M15.5 18.3h6.6'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ErrorIcon = /* @__PURE__ */ createIcon('sgi-icon--error sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M8.3 8.3 15.7 15.7M15.7 8.3 8.3 15.7'
          fill='none'
          strokeWidth='2.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const ExchangeIcon = /* @__PURE__ */ createIcon('sgi-icon--exchange', () => (
  <>
    <path
      d='M4 8.5h15M15 4l4.8 4.5L15 13'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M20 15.5H5M9 11l-4.8 4.5L9 20'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ExternalIcon = /* @__PURE__ */ createIcon('sgi-icon--external', () => (
  <>
    <path
      className='sgi-back'
      d='M11 5H7a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <g className='sgi-nudge'>
      <path
        d='M14.5 3.5h6v6M20 4 11.5 12.5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.8'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const EyeIcon = /* @__PURE__ */ createIcon('sgi-icon--eye', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path d='M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M12 4.5c4.8 0 8.3 2.7 10.2 6 .5.9.5 2 0 3-1.9 3.3-5.4 6-10.2 6s-8.3-2.7-10.2-6c-.5-1-.5-2.1 0-3C3.7 7.2 7.2 4.5 12 4.5Z'
        fillRule='evenodd'
      />
    </g>
    <path
      className='sgi-look'
      d='M8.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z'
      fillRule='evenodd'
    />
  </>
))

export const EyeOffIcon = /* @__PURE__ */ createIcon('sgi-icon--eye-off sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M3 2.5 21.5 21'
          fill='none'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M12 4.5c4.8 0 8.3 2.7 10.2 6 .5.9.5 2 0 3-1.9 3.3-5.4 6-10.2 6s-8.3-2.7-10.2-6c-.5-1-.5-2.1 0-3C3.7 7.2 7.2 4.5 12 4.5Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M4 4.8 19.5 20.3'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const FavoritesIcon = /* @__PURE__ */ createIcon('sgi-icon--favorites', id => (
  <>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M12 21c-.5 0-1-.2-1.4-.5C5.6 16.6 2 13.3 2 9.1 2 5.9 4.4 3.5 7.4 3.5c1.8 0 3.5.9 4.6 2.3 1.1-1.4 2.8-2.3 4.6-2.3 3 0 5.4 2.4 5.4 5.6 0 4.2-3.6 7.5-8.6 11.4-.4.3-.9.5-1.4.5Z'
        fillRule='evenodd'
        transform='translate(11.4 .2) rotate(14 6 6) scale(.5)'
      />
    </g>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <path
        d='M12 21c-.5 0-1-.2-1.4-.5C5.6 16.6 2 13.3 2 9.1 2 5.9 4.4 3.5 7.4 3.5c1.8 0 3.5.9 4.6 2.3 1.1-1.4 2.8-2.3 4.6-2.3 3 0 5.4 2.4 5.4 5.6 0 4.2-3.6 7.5-8.6 11.4-.4.3-.9.5-1.4.5Z'
        fillRule='evenodd'
        transform='translate(-.4 3.3) scale(.86)'
        fill='#000'
        stroke='#000'
        strokeWidth='3.5'
      />
    </mask>
    <g className='sgi-beat'>
      <path
        d='M12 21c-.5 0-1-.2-1.4-.5C5.6 16.6 2 13.3 2 9.1 2 5.9 4.4 3.5 7.4 3.5c1.8 0 3.5.9 4.6 2.3 1.1-1.4 2.8-2.3 4.6-2.3 3 0 5.4 2.4 5.4 5.6 0 4.2-3.6 7.5-8.6 11.4-.4.3-.9.5-1.4.5ZM7.5 6.2c-1.7 0-2.9 1.3-2.9 3a.95.95 0 0 0 1.9 0c0-.7.4-1.1 1-1.1a.95.95 0 0 0 0-1.9Z'
        fillRule='evenodd'
        transform='translate(-.4 3.3) scale(.86)'
      />
    </g>
  </>
))

export const FilterIcon = /* @__PURE__ */ createIcon('sgi-icon--filter sgi-hop', () => (
  <>
    <path
      d='M4.2 2.8h15.6c1.7 0 2.5 2 1.4 3.2L19.6 8H4.4L2.8 6C1.7 4.8 2.5 2.8 4.2 2.8Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M5.9 9.7h12.2l-3.4 3.9c-.3.4-.5.8-.5 1.3v3.5c0 .5-.2 1-.6 1.300l-2.200 1.700c-.7.500-1.600 0-1.600-.800v-5.700c0-.500-.200-.900-.500-1.300Z'
      fillRule='evenodd'
    />
  </>
))

export const FlagIcon = /* @__PURE__ */ createIcon('sgi-icon--flag', () => (
  <>
    <path
      className='sgi-back'
      d='M5 3v18.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-wave'
      d='M7.5 3.7c3.5-1.9 6 1.3 9.5.4 1-.3 2-.5 2.8-.6.7 0 1.2.4 1.2 1.1v8.1c0 .7-.5 1.3-1.2 1.5-4.3 1.4-7.3-2.2-12.3 0Z'
      fillRule='evenodd'
    />
  </>
))

export const FlameIcon = /* @__PURE__ */ createIcon('sgi-icon--flame sgi-rumble', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M12.3 11.6c.3 2.3 3.6 3.2 3.6 6.4a3.9 3.9 0 0 1-7.8 0c0-1.7.8-2.6 1.5-3.2.4 1 .9 1.3 1.4 1.3.9-1 .4-2.9 1.3-4.5Z'
          strokeWidth='2.4'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M12.7 1.6c-.7-.5-1.6.1-1.5.9.4 3.3-1.3 4.8-3.1 6.7-.5-.6-.8-1.2-.9-1.9-.2-.8-1.2-1.1-1.7-.4C4.2 8.6 3.3 10.9 3.3 13.4a8.7 8.7 0 0 0 17.4 0c0-5.5-4-8.9-8-11.8Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M12.3 11.6c.3 2.3 3.6 3.2 3.6 6.4a3.9 3.9 0 0 1-7.8 0c0-1.7.8-2.6 1.5-3.2.4 1 .9 1.3 1.4 1.3.9-1 .4-2.9 1.3-4.5Z'
      fillRule='evenodd'
    />
  </>
))

export const FlaskIcon = /* @__PURE__ */ createIcon('sgi-icon--flask sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M8.7 4.2v5.2L3.4 18c-1.2 2 .2 4.5 2.5 4.5h12.2c2.3 0 3.7-2.5 2.5-4.5l-5.3-8.6V4.2Z'
      fillRule='evenodd'
    />
    <path
      d='M6.9 14.7h10.2l2 3.3c.7 1.2-.1 2.7-1.5 2.7H6.4c-1.4 0-2.2-1.5-1.5-2.7Z'
      fillRule='evenodd'
    />
    <path
      d='M8.2 1.5h7.6a1.5 1.5 0 0 1 1.5 1.5v0a1.5 1.5 0 0 1 -1.5 1.5h-7.6a1.5 1.5 0 0 1 -1.5 -1.5v0a1.5 1.5 0 0 1 1.5 -1.5Z'
      fillRule='evenodd'
    />
  </>
))

export const FolderIcon = /* @__PURE__ */ createIcon('sgi-icon--folder sgi-hop', () => (
  <>
    <path d='M2 9.5h20v7.8a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 17.3Z' fillRule='evenodd' />
    <path
      className='sgi-back'
      d='M5.5 3.2h3.4c.9 0 1.8.4 2.4 1.1l.9 1c.2.3.5.4.9.4h5.4A3.5 3.5 0 0 1 22 8H2V6.7a3.5 3.5 0 0 1 3.5-3.5Z'
      fillRule='evenodd'
    />
  </>
))

export const FontIcon = /* @__PURE__ */ createIcon('sgi-icon--font sgi-hop', () => (
  <>
    <path
      d='M3 19 8.5 5 14 19M4.9 14.5h7.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M21 12v7M21 15.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const FreeGamesIcon = /* @__PURE__ */ createIcon('sgi-icon--free-games', () => (
  <>
    <path
      className='sgi-back'
      d='M4 13.5h7.1V22H6.5A2.5 2.5 0 0 1 4 19.5ZM12.9 13.5H20v6a2.5 2.5 0 0 1-2.5 2.5h-4.6Z'
      fillRule='evenodd'
    />
    <g className='sgi-lid'>
      <path
        d='M4.1 8.3h15.8a1.5 1.5 0 0 1 1.5 1.5v0.9a1.5 1.5 0 0 1 -1.5 1.5h-15.8a1.5 1.5 0 0 1 -1.5 -1.5v-0.9a1.5 1.5 0 0 1 1.5 -1.5Z'
        fillRule='evenodd'
      />
      <path
        d='M11.2 7.5C8 7.7 5.9 6.7 5.9 4.7c0-1.5 1.1-2.6 2.6-2.6 1.7 0 2.9 1.3 3.5 3 .6-1.7 1.8-3 3.5-3 1.5 0 2.6 1.1 2.6 2.6 0 2-2.1 3-5.3 2.8ZM8.6 3.9a.8.8 0 0 0-.8.8c0 .6.7 1 2.3 1.1-.4-1.2-.9-1.9-1.5-1.9ZM15.4 3.9c-.6 0-1.1.7-1.5 1.9 1.6-.1 2.3-.5 2.3-1.1a.8.8 0 0 0-.8-.8Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const GamesIcon = /* @__PURE__ */ createIcon('sgi-icon--games sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M5.2 5.6C5.4 4.1 6.4 3.4 7.7 3.4h.9c1 0 1.6.6 1.6 1.5v.7ZM13.8 5.6v-.7c0-.9.6-1.5 1.6-1.5h.9c1.3 0 2.3.7 2.5 2.2Z'
      fillRule='evenodd'
    />
    <path
      d='M7.3 7h9.4c2.7 0 4.5 1.7 5 4.3l1 5.2c.5 2.3-.9 4.1-2.9 4.1-1.2 0-2.1-.5-2.8-1.5l-1.2-1.7H8.2L7 19.1c-.7 1-1.6 1.5-2.8 1.5-2 0-3.4-1.8-2.9-4.1l1-5.2C2.8 8.7 4.6 7 7.3 7ZM7.2 9.7v1.5h-1.5a.9.9 0 0 0 0 1.8h1.5v1.5a.9.9 0 0 0 1.8 0v-1.5h1.5a.9.9 0 0 0 0-1.8h-1.5v-1.5a.9.9 0 0 0-1.8 0ZM16.35 10.7a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM13.95 13.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0Z'
      fillRule='evenodd'
    />
  </>
))

export const GemIcon = /* @__PURE__ */ createIcon('sgi-icon--gem sgi-rumble', () => (
  <>
    <path d='M8.3 3h7.4L17.5 8.5H6.5ZM7 10.3h10L12 21.8Z' fillRule='evenodd' />
    <path
      className='sgi-back'
      d='M6.4 3 4.7 8.5H1.5l3.2-4.7C5.1 3.3 5.7 3 6.4 3ZM17.6 3c.7 0 1.3.3 1.7.8l3.2 4.7h-3.2ZM1.7 10.3h3.4l4.2 9.6ZM22.3 10.3h-3.4l-4.2 9.6Z'
      fillRule='evenodd'
    />
  </>
))

export const GithubIcon = /* @__PURE__ */ createIcon('sgi-icon--github sgi-hop', () => (
  <path d='M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' />
))

export const GlobeIcon = /* @__PURE__ */ createIcon('sgi-icon--globe sgi-hop', () => (
  <>
    <path className='sgi-back' d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    <path
      d='M12 2.8c-5.5 5-5.5 13.4 0 18.4 5.5-5 5.5-13.4 0-18.4ZM3 12h18'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const GooglePayIcon = /* @__PURE__ */ createIcon('sgi-icon--google-pay sgi-hop', () => (
  <path d='M3.963 7.235A3.963 3.963 0 00.422 9.419a3.963 3.963 0 000 3.559 3.963 3.963 0 003.541 2.184c1.07 0 1.97-.352 2.627-.957.748-.69 1.18-1.71 1.18-2.916a4.722 4.722 0 00-.07-.806H3.964v1.526h2.14a1.835 1.835 0 01-.79 1.205c-.356.241-.814.379-1.35.379-1.034 0-1.911-.697-2.225-1.636a2.375 2.375 0 010-1.517c.314-.94 1.191-1.636 2.225-1.636a2.152 2.152 0 011.52.594l1.132-1.13a3.808 3.808 0 00-2.652-1.033zm6.501.55v6.9h.886V11.89h1.465c.603 0 1.11-.196 1.522-.588a1.911 1.911 0 00.635-1.464 1.92 1.92 0 00-.635-1.456 2.125 2.125 0 00-1.522-.598zm2.427.85a1.156 1.156 0 01.823.365 1.176 1.176 0 010 1.686 1.171 1.171 0 01-.877.357H11.35V8.635h1.487a1.156 1.156 0 01.054 0zm4.124 1.175c-.842 0-1.477.308-1.907.925l.781.491c.288-.417.68-.626 1.175-.626a1.255 1.255 0 01.856.323 1.009 1.009 0 01.366.785v.202c-.34-.193-.774-.289-1.3-.289-.617 0-1.11.145-1.479.434-.37.288-.554.677-.554 1.165a1.476 1.476 0 00.525 1.156c.35.308.785.463 1.305.463.61 0 1.098-.27 1.465-.81h.038v.655h.848v-2.909c0-.61-.19-1.09-.568-1.44-.38-.35-.896-.525-1.551-.525zm2.263.154l1.946 4.422-1.098 2.38h.915L24 9.963h-.965l-1.368 3.391h-.02l-1.406-3.39zm-2.146 2.368c.494 0 .88.11 1.156.33 0 .372-.147.696-.44.973a1.413 1.413 0 01-.997.414 1.081 1.081 0 01-.69-.232.708.708 0 01-.293-.578c0-.257.12-.47.363-.647.24-.173.54-.26.9-.26Z' />
))

export const GridIcon = /* @__PURE__ */ createIcon('sgi-icon--grid sgi-hop', () => (
  <>
    <path
      d='M5 2.5h3.5a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1 -2.5 2.5h-3.5a2.5 2.5 0 0 1 -2.5 -2.5v-3.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M15.5 2.5h3.5a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1 -2.5 2.5h-3.5a2.5 2.5 0 0 1 -2.5 -2.5v-3.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M5 13h3.5a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1 -2.5 2.5h-3.5a2.5 2.5 0 0 1 -2.5 -2.5v-3.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      d='M15.5 13h3.5a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1 -2.5 2.5h-3.5a2.5 2.5 0 0 1 -2.5 -2.5v-3.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
  </>
))

export const GripIcon = /* @__PURE__ */ createIcon('sgi-icon--grip', () => (
  <>
    <path d='M6.4 5.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
    <path d='M6.4 12a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
    <path d='M6.4 18.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
    <path d='M13.8 5.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
    <path d='M13.8 12a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
    <path d='M13.8 18.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z' fillRule='evenodd' />
  </>
))

export const HammerIcon = /* @__PURE__ */ createIcon('sgi-icon--hammer', () => (
  <>
    <g className='sgi-swing'>
      <g transform='rotate(42 12 12)'>
        <path
          className='sgi-back'
          d='M11.9 11h0.2a1.7 1.7 0 0 1 1.7 1.7v8.9a1.7 1.7 0 0 1 -1.7 1.7h-0.2a1.7 1.7 0 0 1 -1.7 -1.7v-8.9a1.7 1.7 0 0 1 1.7 -1.7Z'
          fillRule='evenodd'
        />
        <path
          d='M6.5 2.2h9c3 0 5 1.3 6 3.6.3.7-.2 1.4-.9 1.4h-2.6c-.8 0-1.3.4-1.5 1.1-.1.7-.6 1.1-1.3 1.1H6.5A2.5 2.5 0 0 1 4 6.9V4.7a2.5 2.5 0 0 1 2.5-2.5Z'
          fillRule='evenodd'
        />
      </g>
    </g>
  </>
))

export const HashIcon = /* @__PURE__ */ createIcon('sgi-icon--hash sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      stroke='currentColor'
      strokeWidth='3.2'
      strokeLinecap='round'
      d='M3.8 8.6h17M3.2 15.4h17'
    />
    <path
      stroke='currentColor'
      strokeWidth='3.2'
      strokeLinecap='round'
      d='M9.6 3.6 7.2 20.4M16.8 3.6 14.4 20.4'
    />
  </>
))

export const HelpIcon = /* @__PURE__ */ createIcon('sgi-icon--help sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M9 9.2a3 3 0 1 1 4.4 2.7c-.9.5-1.4 1-1.4 2'
          fill='none'
          strokeWidth='2.3'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path d='M10.6 17.3a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const HistoryIcon = /* @__PURE__ */ createIcon('sgi-icon--history', () => (
  <>
    <path
      className='sgi-back'
      d='M3.5 4v5h5M4 9a9 9 0 1 1-1 5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-hands-back'
      d='M12.3 7.5V12l3.2 2.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const HomeIcon = /* @__PURE__ */ createIcon('sgi-icon--home sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M4.3 12.8 12 6l7.7 6.8v6a3 3 0 0 1-3 3h-2.2v-4.2a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5v4.2H7.3a3 3 0 0 1-3-3Z'
      fillRule='evenodd'
    />
    <path
      d='M2.6 11 10.9 3.6a1.7 1.7 0 0 1 2.2 0L21.4 11'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const IdlingIcon = /* @__PURE__ */ createIcon('sgi-icon--idling', () => (
  <>
    <path
      d='M3 8.3c0-2.3 2.5-3.8 4.5-2.6l9.7 5.7c2 1.2 2 4 0 5.2l-9.7 5.7C5.5 23.5 3 22 3 19.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back sgi-snooze'
      d='M15.4 2.6h5.4l-5.4 5.9h5.4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ImageIcon = /* @__PURE__ */ createIcon('sgi-icon--image', () => (
  <>
    <path
      className='sgi-back'
      d='M6 3.5h12a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4Z'
      fillRule='evenodd'
    />
    <path
      d='M2 16.2 6.7 11.4c1-1 2.6-1 3.6 0l4 4 1.3-1.2c1-1 2.6-1 3.6 0l2.8 2.7a4 4 0 0 1-3.9 3.6H6a4 4 0 0 1-4-4Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-rise'
      d='M14.1 8.7a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z'
      fillRule='evenodd'
    />
  </>
))

export const InfoIcon = /* @__PURE__ */ createIcon('sgi-icon--info sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M12 11.5v5.5'
          fill='none'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path d='M10.45 7.4a1.55 1.55 0 1 0 3.1 0a1.55 1.55 0 1 0 -3.1 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const InventoryIcon = /* @__PURE__ */ createIcon('sgi-icon--inventory sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M8.7 6V4.8A2.3 2.3 0 0 1 11 2.5h2a2.3 2.3 0 0 1 2.3 2.3V6'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      strokeLinecap='round'
    />
    <path
      className='sgi-back'
      d='M2.9 12.5c-1 .2-1.7 1-1.7 2.2v3c0 1.2.7 2 1.7 2.2ZM21.1 12.5c1 .2 1.7 1 1.7 2.2v3c0 1.2-.7 2-1.7 2.2Z'
      fillRule='evenodd'
    />
    <path
      d='M10.7 5.2h2.6c4 0 6.5 2.5 6.5 6.5v6.8a3.5 3.5 0 0 1-3.5 3.5H7.7a3.5 3.5 0 0 1-3.5-3.5v-6.8c0-4 2.5-6.5 6.5-6.5ZM9.7 8.6a.95.95 0 0 0 0 1.9h4.6a.95.95 0 0 0 0-1.9ZM7.3 14.4v4.1c0 .5.4.9.9.9h7.6c.5 0 .9-.4.9-.9v-4.1h-3v1a.9.9 0 0 1-1.8 0v-1Z'
      fillRule='evenodd'
    />
  </>
))

export const JavascriptIcon = /* @__PURE__ */ createIcon('sgi-icon--javascript sgi-hop', () => (
  <path d='M0 0h24v24H0V0zm22.034 18.276c-.175-1.095-.888-2.015-3.003-2.873-.736-.345-1.554-.585-1.797-1.14-.091-.33-.105-.51-.046-.705.15-.646.915-.84 1.515-.66.39.12.75.42.976.9 1.034-.676 1.034-.676 1.755-1.125-.27-.42-.404-.601-.586-.78-.63-.705-1.469-1.065-2.834-1.034l-.705.089c-.676.165-1.32.525-1.71 1.005-1.14 1.291-.811 3.541.569 4.471 1.365 1.02 3.361 1.244 3.616 2.205.24 1.17-.87 1.545-1.966 1.41-.811-.18-1.26-.586-1.755-1.336l-1.83 1.051c.21.48.45.689.81 1.109 1.74 1.756 6.09 1.666 6.871-1.004.029-.09.24-.705.074-1.65l.046.067zm-8.983-7.245h-2.248c0 1.938-.009 3.864-.009 5.805 0 1.232.063 2.363-.138 2.711-.33.689-1.18.601-1.566.48-.396-.196-.597-.466-.83-.855-.063-.105-.11-.196-.127-.196l-1.825 1.125c.305.63.75 1.172 1.324 1.517.855.51 2.004.675 3.207.405.783-.226 1.458-.691 1.811-1.411.51-.93.402-2.07.397-3.346.012-2.054 0-4.109 0-6.179l.004-.056z' />
))

export const KeyIcon = /* @__PURE__ */ createIcon('sgi-icon--key', () => (
  <>
    <g className='sgi-turn'>
      <g transform='rotate(-45 12 12)'>
        <path
          className='sgi-back'
          d='M11 12h11.3M17 12.5v3.8M21.5 12.5v3'
          fill='none'
          stroke='currentColor'
          strokeWidth='2.7'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path
          d='M0.7 12a5.6 5.6 0 1 0 11.2 0a5.6 5.6 0 1 0 -11.2 0ZM4.2 12a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z'
          fillRule='evenodd'
        />
      </g>
    </g>
  </>
))

export const KeyboardIcon = /* @__PURE__ */ createIcon('sgi-icon--keyboard sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M5 5h14a3.5 3.5 0 0 1 3.5 3.5v7.5a3.5 3.5 0 0 1 -3.5 3.5h-14a3.5 3.5 0 0 1 -3.5 -3.5v-7.5a3.5 3.5 0 0 1 3.5 -3.5Z'
      fillRule='evenodd'
    />
    <path
      d='M4.75 9.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM8.75 9.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM12.75 9.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM16.75 9.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM4.75 13a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM16.75 13a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0Z'
      fillRule='evenodd'
    />
    <path
      d='M9.5 15.5h5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path d='M9.99 12.9a0.01 0.01 0 1 0 0.02 0a0.01 0.01 0 1 0 -0.02 0Z' fillRule='evenodd' />
  </>
))

export const LanguageIcon = /* @__PURE__ */ createIcon('sgi-icon--language sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M2.5 5.5h10M7.5 3v2.5M10.5 5.5c-.6 4-3.6 7-7.5 8.3M5 8.5c1 2.5 3.2 4.3 6 5.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M11.5 21 16.3 10 21 21M13.2 17.5h6.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const LayersIcon = /* @__PURE__ */ createIcon('sgi-icon--layers sgi-hop', () => (
  <>
    <path
      d='M10.7 2.4a3 3 0 0 1 2.6 0l8 3.9c1 .5 1 2 0 2.5l-8 3.9a3 3 0 0 1-2.6 0l-8-3.9c-1-.5-1-2 0-2.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M3 13.2l7.7 3.7a3 3 0 0 0 2.6 0L21 13.2M3 17.7l7.7 3.7a3 3 0 0 0 2.6 0L21 17.7'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const LayoutIcon = /* @__PURE__ */ createIcon('sgi-icon--layout sgi-hop', () => (
  <>
    <path
      d='M5 3h14a2.5 2.5 0 0 1 2.5 2.5v1.5a2.5 2.5 0 0 1 -2.5 2.5h-14a2.5 2.5 0 0 1 -2.5 -2.5v-1.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M5 11.5h2a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1 -2.5 2.5h-2a2.5 2.5 0 0 1 -2.5 -2.5v-4.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      d='M14 11.5h5a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1 -2.5 2.5h-5a2.5 2.5 0 0 1 -2.5 -2.5v-4.5a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
  </>
))

export const LinesIcon = /* @__PURE__ */ createIcon('sgi-icon--lines', () => (
  <>
    <path
      d='M4 7h16M4 17h16'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.9'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M4 12h16'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.9'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const LinkIcon = /* @__PURE__ */ createIcon('sgi-icon--link sgi-tilt', () => (
  <>
    <path
      className='sgi-back'
      d='M12.6 7.2l1.6-1.6a4.3 4.3 0 0 1 6.1 6.1l-3 3a4.3 4.3 0 0 1-3.6 1.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M11.4 16.8l-1.6 1.6a4.3 4.3 0 0 1-6.1-6.1l3-3a4.3 4.3 0 0 1 3.6-1.2M9.3 14.7l5.4-5.4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const LinuxIcon = /* @__PURE__ */ createIcon('sgi-icon--linux sgi-hop', () => (
  <path d='M12.504 0c-.155 0-.315.008-.48.021-4.226.333-3.105 4.807-3.17 6.298-.076 1.092-.3 1.953-1.05 3.02-.885 1.051-2.127 2.75-2.716 4.521-.278.832-.41 1.684-.287 2.489a.424.424 0 00-.11.135c-.26.268-.45.6-.663.839-.199.199-.485.267-.797.4-.313.136-.658.269-.864.68-.09.189-.136.394-.132.602 0 .199.027.4.055.536.058.399.116.728.04.97-.249.68-.28 1.145-.106 1.484.174.334.535.47.94.601.81.2 1.91.135 2.774.6.926.466 1.866.67 2.616.47.526-.116.97-.464 1.208-.946.587-.003 1.23-.269 2.26-.334.699-.058 1.574.267 2.577.2.025.134.063.198.114.333l.003.003c.391.778 1.113 1.132 1.884 1.071.771-.06 1.592-.536 2.257-1.306.631-.765 1.683-1.084 2.378-1.503.348-.199.629-.469.649-.853.023-.4-.2-.811-.714-1.376v-.097l-.003-.003c-.17-.2-.25-.535-.338-.926-.085-.401-.182-.786-.492-1.046h-.003c-.059-.054-.123-.067-.188-.135a.357.357 0 00-.19-.064c.431-1.278.264-2.55-.173-3.694-.533-1.41-1.465-2.638-2.175-3.483-.796-1.005-1.576-1.957-1.56-3.368.026-2.152.236-6.133-3.544-6.139zm.529 3.405h.013c.213 0 .396.062.584.198.19.135.33.332.438.533.105.259.158.459.166.724 0-.02.006-.04.006-.06v.105a.086.086 0 01-.004-.021l-.004-.024a1.807 1.807 0 01-.15.706.953.953 0 01-.213.335.71.71 0 00-.088-.042c-.104-.045-.198-.064-.284-.133a1.312 1.312 0 00-.22-.066c.05-.06.146-.133.183-.198.053-.128.082-.264.088-.402v-.02a1.21 1.21 0 00-.061-.4c-.045-.134-.101-.2-.183-.333-.084-.066-.167-.132-.267-.132h-.016c-.093 0-.176.03-.262.132a.8.8 0 00-.205.334 1.18 1.18 0 00-.09.4v.019c.002.089.008.179.02.267-.193-.067-.438-.135-.607-.202a1.635 1.635 0 01-.018-.2v-.02a1.772 1.772 0 01.15-.768c.082-.22.232-.406.43-.533a.985.985 0 01.594-.2zm-2.962.059h.036c.142 0 .27.048.399.135.146.129.264.288.344.465.09.199.14.4.153.667v.004c.007.134.006.2-.002.266v.08c-.03.007-.056.018-.083.024-.152.055-.274.135-.393.2.012-.09.013-.18.003-.267v-.015c-.012-.133-.04-.2-.082-.333a.613.613 0 00-.166-.267.248.248 0 00-.183-.064h-.021c-.071.006-.13.04-.186.132a.552.552 0 00-.12.27.944.944 0 00-.023.33v.015c.012.135.037.2.08.334.046.134.098.2.166.268.01.009.02.018.034.024-.07.057-.117.07-.176.136a.304.304 0 01-.131.068 2.62 2.62 0 01-.275-.402 1.772 1.772 0 01-.155-.667 1.759 1.759 0 01.08-.668 1.43 1.43 0 01.283-.535c.128-.133.26-.2.418-.2zm1.37 1.706c.332 0 .733.065 1.216.399.293.2.523.269 1.052.468h.003c.255.136.405.266.478.399v-.131a.571.571 0 01.016.47c-.123.31-.516.643-1.063.842v.002c-.268.135-.501.333-.775.465-.276.135-.588.292-1.012.267a1.139 1.139 0 01-.448-.067 3.566 3.566 0 01-.322-.198c-.195-.135-.363-.332-.612-.465v-.005h-.005c-.4-.246-.616-.512-.686-.71-.07-.268-.005-.47.193-.6.224-.135.38-.271.483-.336.104-.074.143-.102.176-.131h.002v-.003c.169-.202.436-.47.839-.601.139-.036.294-.065.466-.065zm2.8 2.142c.358 1.417 1.196 3.475 1.735 4.473.286.534.855 1.659 1.102 3.024.156-.005.33.018.513.064.646-1.671-.546-3.467-1.089-3.966-.22-.2-.232-.335-.123-.335.59.534 1.365 1.572 1.646 2.757.13.535.16 1.104.021 1.67.067.028.135.06.205.067 1.032.534 1.413.938 1.23 1.537v-.043c-.06-.003-.12 0-.18 0h-.016c.151-.467-.182-.825-1.065-1.224-.915-.4-1.646-.336-1.77.465-.008.043-.013.066-.018.135-.068.023-.139.053-.209.064-.43.268-.662.669-.793 1.187-.13.533-.17 1.156-.205 1.869v.003c-.02.334-.17.838-.319 1.35-1.5 1.072-3.58 1.538-5.348.334a2.645 2.645 0 00-.402-.533 1.45 1.45 0 00-.275-.333c.182 0 .338-.03.465-.067a.615.615 0 00.314-.334c.108-.267 0-.697-.345-1.163-.345-.467-.931-.995-1.788-1.521-.63-.4-.986-.87-1.15-1.396-.165-.534-.143-1.085-.015-1.645.245-1.07.873-2.11 1.274-2.763.107-.065.037.135-.408.974-.396.751-1.14 2.497-.122 3.854a8.123 8.123 0 01.647-2.876c.564-1.278 1.743-3.504 1.836-5.268.048.036.217.135.289.202.218.133.38.333.59.465.21.201.477.335.876.335.039.003.075.006.11.006.412 0 .73-.134.997-.268.29-.134.52-.334.74-.4h.005c.467-.135.835-.402 1.044-.7zm2.185 8.958c.037.6.343 1.245.882 1.377.588.134 1.434-.333 1.791-.765l.211-.01c.315-.007.577.01.847.268l.003.003c.208.199.305.53.391.876.085.4.154.78.409 1.066.486.527.645.906.636 1.14l.003-.007v.018l-.003-.012c-.015.262-.185.396-.498.595-.63.401-1.746.712-2.457 1.57-.618.737-1.37 1.14-2.036 1.191-.664.053-1.237-.2-1.574-.898l-.005-.003c-.21-.4-.12-1.025.056-1.69.176-.668.428-1.344.463-1.897.037-.714.076-1.335.195-1.814.12-.465.308-.797.641-.984l.045-.022zm-10.814.049h.01c.053 0 .105.005.157.014.376.055.706.333 1.023.752l.91 1.664.003.003c.243.533.754 1.064 1.189 1.637.434.598.77 1.131.729 1.57v.006c-.057.744-.48 1.148-1.125 1.294-.645.135-1.52.002-2.395-.464-.968-.536-2.118-.469-2.857-.602-.369-.066-.61-.2-.723-.4-.11-.2-.113-.602.123-1.23v-.004l.002-.003c.117-.334.03-.752-.027-1.118-.055-.401-.083-.71.043-.94.16-.334.396-.4.69-.533.294-.135.64-.202.915-.47h.002v-.002c.256-.268.445-.601.668-.838.19-.201.38-.336.663-.336zm7.159-9.074c-.435.201-.945.535-1.488.535-.542 0-.97-.267-1.28-.466-.154-.134-.28-.268-.373-.335-.164-.134-.144-.333-.074-.333.109.016.129.134.199.2.096.066.215.2.36.333.292.2.68.467 1.167.467.485 0 1.053-.267 1.398-.466.195-.135.445-.334.648-.467.156-.136.149-.267.279-.267.128.016.034.134-.147.332a8.097 8.097 0 01-.69.468zm-1.082-1.583V5.64c-.006-.02.013-.042.029-.05.074-.043.18-.027.26.004.063 0 .16.067.15.135-.006.049-.085.066-.135.066-.055 0-.092-.043-.141-.068-.052-.018-.146-.008-.163-.065zm-.551 0c-.02.058-.113.049-.166.066-.047.025-.086.068-.14.068-.05 0-.13-.02-.136-.068-.01-.066.088-.133.15-.133.08-.031.184-.047.259-.005.019.009.036.03.03.05v.02h.003z' />
))

export const ListIcon = /* @__PURE__ */ createIcon('sgi-icon--list', () => (
  <path
    d='M9.5 6h10.5M9.5 12h10.5M9.5 18h10.5M4 6h.01M4 12h.01M4 18h.01'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.8'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const LockIcon = /* @__PURE__ */ createIcon('sgi-icon--lock sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M7.3 11V7.5a4.7 4.7 0 0 1 9.4 0V11'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M6.8 10h10.4a3.4 3.4 0 0 1 3.4 3.4v5.2a3.4 3.4 0 0 1 -3.4 3.4h-10.4a3.4 3.4 0 0 1 -3.4 -3.4v-5.2a3.4 3.4 0 0 1 3.4 -3.4ZM12 13.3a1.9 1.9 0 0 0-1 3.5v1.2a1 1 0 0 0 2 0v-1.2a1.9 1.9 0 0 0-1-3.5Z'
      fillRule='evenodd'
    />
  </>
))

export const LockOpenIcon = /* @__PURE__ */ createIcon('sgi-icon--lock-open', () => (
  <>
    <g className='sgi-shackle'>
      <path
        className='sgi-back'
        d='M7.2 11V7.3a4.7 4.7 0 0 1 9-1.9'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
    <path
      d='M6.8 10h10.4a3.4 3.4 0 0 1 3.4 3.4v5.2a3.4 3.4 0 0 1 -3.4 3.4h-10.4a3.4 3.4 0 0 1 -3.4 -3.4v-5.2a3.4 3.4 0 0 1 3.4 -3.4ZM12 13.3a1.9 1.9 0 0 0-1 3.5v1.2a1 1 0 0 0 2 0v-1.2a1.9 1.9 0 0 0-1-3.5Z'
      fillRule='evenodd'
    />
  </>
))

export const MailIcon = /* @__PURE__ */ createIcon('sgi-icon--mail sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M2 9.2v7.8A3.5 3.5 0 0 0 5.5 20.5h13A3.5 3.5 0 0 0 22 17V9.2l-8.3 5.2a3.2 3.2 0 0 1-3.4 0Z'
      fillRule='evenodd'
    />
    <path
      d='M5.5 3.5h13A3.5 3.5 0 0 1 22 7l-9.3 5.8a1.3 1.3 0 0 1-1.4 0L2 7a3.5 3.5 0 0 1 3.5-3.5Z'
      fillRule='evenodd'
    />
  </>
))

export const MastercardIcon = /* @__PURE__ */ createIcon('sgi-icon--mastercard sgi-hop', () => (
  <path d='M11.343 18.031c.058.049.12.098.181.146-1.177.783-2.59 1.238-4.107 1.238C3.32 19.416 0 16.096 0 12c0-4.095 3.32-7.416 7.416-7.416 1.518 0 2.931.456 4.105 1.238-.06.051-.12.098-.165.15C9.6 7.489 8.595 9.688 8.595 12c0 2.311 1.001 4.51 2.748 6.031zm5.241-13.447c-1.52 0-2.931.456-4.105 1.238.06.051.12.098.165.15C14.4 7.489 15.405 9.688 15.405 12c0 2.31-1.001 4.507-2.748 6.031-.058.049-.12.098-.181.146 1.177.783 2.588 1.238 4.107 1.238C20.68 19.416 24 16.096 24 12c0-4.094-3.32-7.416-7.416-7.416zM12 6.174c-.096.075-.189.15-.28.231C10.156 7.764 9.169 9.765 9.169 12c0 2.236.987 4.236 2.551 5.595.09.08.185.158.28.232.096-.074.189-.152.28-.232 1.563-1.359 2.551-3.359 2.551-5.595 0-2.235-.987-4.236-2.551-5.595-.09-.08-.184-.156-.28-.231z' />
))

export const MedalIcon = /* @__PURE__ */ createIcon('sgi-icon--medal sgi-ring', () => (
  <>
    <path
      className='sgi-back'
      d='M7.3 13.5 4 21.3c-.3.7.4 1.4 1.1 1.2l2.6-.6 1.4 1.3c.5.5 1.3.3 1.6-.3l2.3-5ZM16.7 13.5l3.3 7.8c.3.7-.4 1.4-1.1 1.2l-2.6-.6-1.4 1.3c-.5.5-1.3.3-1.6-.3l-2.3-5Z'
      fillRule='evenodd'
    />
    <path
      d='M4.5 8.7a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0 -15 0ZM12 4.6L13.18 7.28L16.09 7.57L13.9 9.52L14.53 12.38L12 10.9L9.47 12.38L10.1 9.52L7.91 7.57L10.82 7.28Z'
      fillRule='evenodd'
    />
  </>
))

export const MegaphoneIcon = /* @__PURE__ */ createIcon('sgi-icon--megaphone sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M4.5 8.5H9v7.5H4.5A2.7 2.7 0 0 1 1.8 13.3v-2.1A2.7 2.7 0 0 1 4.5 8.5ZM5 17.5h4l.8 3c.2.9-.4 1.7-1.3 1.7h-1c-.6 0-1.1-.4-1.3-1Z'
      fillRule='evenodd'
    />
    <path
      d='M10.7 8.2 17.5 3.4c1-.7 2.3 0 2.3 1.2v3.2a4.6 4.6 0 0 1 0 8.9v3.2c0 1.2-1.3 1.9-2.3 1.2l-6.8-4.8Z'
      fillRule='evenodd'
    />
  </>
))

export const MenuIcon = /* @__PURE__ */ createIcon('sgi-icon--menu', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g className='sgi-drop'>
        <path
          d='M7.5 10.3 12 14.8l4.5-4.5'
          fill='none'
          stroke='#000'
          strokeWidth='2.9'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M8.5 2.5h7a6 6 0 0 1 6 6v7a6 6 0 0 1 -6 6h-7a6 6 0 0 1 -6 -6v-7a6 6 0 0 1 6 -6Z'
        fillRule='evenodd'
      />
    </g>
    <g className='sgi-drop'>
      <path
        className='sgi-back'
        d='M7.5 10.3 12 14.8l4.5-4.5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.9'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const MessagesIcon = /* @__PURE__ */ createIcon('sgi-icon--messages sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M11 8.7h8A4.2 4.2 0 0 1 23.5 13v3.5A4.2 4.2 0 0 1 19 21h-8a4.2 4.2 0 0 1-4.5-4.5V13A4.2 4.2 0 0 1 11 8.7Z'
          strokeWidth='0'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M5.5 2h9A3.5 3.5 0 0 1 18 5.5V9a3.5 3.5 0 0 1-3.5 3.5H7.2L4 15.3c-.6.5-1.5.1-1.5-.7V11.5A3.5 3.5 0 0 1 2 9V5.5A3.5 3.5 0 0 1 5.5 2Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M11.5 10h7a3.5 3.5 0 0 1 3.5 3.5v2.3c0 .9-.2 1.6-.6 2.2v3.5c0 .8-.9 1.2-1.5.7l-3.1-2.7h-5.3A3.5 3.5 0 0 1 8 16v-2.5A3.5 3.5 0 0 1 11.5 10Z'
      fillRule='evenodd'
    />
  </>
))

export const MinusIcon = /* @__PURE__ */ createIcon('sgi-icon--minus', () => (
  <path
    d='M5 12h14'
    fill='none'
    stroke='currentColor'
    strokeWidth='3.2'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const MonitorIcon = /* @__PURE__ */ createIcon('sgi-icon--monitor sgi-hop', () => (
  <>
    <path
      d='M5 3h14a3.5 3.5 0 0 1 3.5 3.5v7a3.5 3.5 0 0 1 -3.5 3.5h-14a3.5 3.5 0 0 1 -3.5 -3.5v-7a3.5 3.5 0 0 1 3.5 -3.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M9.5 18.5h5l.5 1.5h1.5a1.2 1.2 0 0 1 0 2.4h-9a1.2 1.2 0 0 1 0-2.4H9Z'
      fillRule='evenodd'
    />
  </>
))

export const MoonIcon = /* @__PURE__ */ createIcon('sgi-icon--moon sgi-tilt', () => (
  <>
    <path
      d='M10.3 2.2c.9-.2 1.5.8 1 1.5a7.5 7.5 0 0 0 9.2 11.2c.8-.4 1.7.4 1.4 1.2A10.2 10.2 0 1 1 10.3 2.2Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back sgi-twinkle'
      d='M18 2.4Q18.48 5.52 21.6 6Q18.48 6.48 18 9.6Q17.52 6.48 14.4 6Q17.52 5.52 18 2.4Z'
      fillRule='evenodd'
    />
  </>
))

export const PackIcon = /* @__PURE__ */ createIcon('sgi-icon--pack', () => (
  <>
    <g className='sgi-tilt'>
      <path className='sgi-back' d='M5.5 5.5h13v13h-13Z' fillRule='evenodd' />
      <path
        d='M12 7.7L13.18 10.38L16.09 10.67L13.9 12.62L14.53 15.48L12 14L9.47 15.48L10.1 12.62L7.91 10.67L10.82 10.38Z'
        fillRule='evenodd'
      />
      <path
        d='M5 1.8h14c.6 0 1 .4 1 1v2.4H4V2.8c0-.6.4-1 1-1ZM4 18.8h16v2.4c0 .6-.4 1-1 1H5c-.6 0-1-.4-1-1Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const PaletteIcon = /* @__PURE__ */ createIcon('sgi-icon--palette sgi-tilt', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path d='M5.65 11.5a1.65 1.65 0 1 0 3.3 0a1.65 1.65 0 1 0 -3.3 0Z' strokeWidth='0' />
        <path d='M8.55 7a1.65 1.65 0 1 0 3.3 0a1.65 1.65 0 1 0 -3.3 0Z' strokeWidth='0' />
        <path d='M13.65 7.3a1.65 1.65 0 1 0 3.3 0a1.65 1.65 0 1 0 -3.3 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M12 1.8C6.3 1.8 1.8 6.3 1.8 12S6.3 22.2 12 22.2c1.7 0 2.7-1.2 2.7-2.6 0-.7-.3-1.3-.6-1.8-.3-.4-.5-.9-.5-1.4 0-1.3 1-2.3 2.3-2.3h2.5c2.2 0 3.8-1.7 3.8-3.8 0-4.8-4.5-8.5-10.2-8.5Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const PasteIcon = /* @__PURE__ */ createIcon('sgi-icon--paste sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M7.5 3.5h9A3.5 3.5 0 0 1 20 7v11.5a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 18.5V7a3.5 3.5 0 0 1 3.5-3.5ZM8.5 11.2a1.1 1.1 0 0 0 0 2.2h7a1.1 1.1 0 0 0 0-2.2ZM8.5 15.7a1.1 1.1 0 0 0 0 2.2h4a1.1 1.1 0 0 0 0-2.2Z'
      fillRule='evenodd'
    />
    <path
      d='M9.4 1.5h5.2a1.9 1.9 0 0 1 1.9 1.9v1.4a1.9 1.9 0 0 1 -1.9 1.9h-5.2a1.9 1.9 0 0 1 -1.9 -1.9v-1.4a1.9 1.9 0 0 1 1.9 -1.9Z'
      fillRule='evenodd'
    />
  </>
))

export const PauseIcon = /* @__PURE__ */ createIcon('sgi-icon--pause', () => (
  <>
    <path
      d='M6.7 3h1.4a2.2 2.2 0 0 1 2.2 2.2v13.6a2.2 2.2 0 0 1 -2.2 2.2h-1.4a2.2 2.2 0 0 1 -2.2 -2.2v-13.6a2.2 2.2 0 0 1 2.2 -2.2Z'
      fillRule='evenodd'
    />
    <path
      d='M15.9 3h1.4a2.2 2.2 0 0 1 2.2 2.2v13.6a2.2 2.2 0 0 1 -2.2 2.2h-1.4a2.2 2.2 0 0 1 -2.2 -2.2v-13.6a2.2 2.2 0 0 1 2.2 -2.2Z'
      fillRule='evenodd'
    />
  </>
))

export const PaypalIcon = /* @__PURE__ */ createIcon('sgi-icon--paypal sgi-hop', () => (
  <path d='M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z' />
))

export const PencilIcon = /* @__PURE__ */ createIcon('sgi-icon--pencil sgi-rumble', () => (
  <>
    <path
      d='M4.3 14.6 14.2 4.7l5.1 5.1-9.9 9.9c-.3.3-.7.5-1.1.6l-4.5 1c-.7.2-1.3-.4-1.1-1.1l1-4.5c.1-.4.3-.8.6-1.1Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M15.5 3.4l.9-.9a2.7 2.7 0 0 1 3.8 0l1.3 1.3a2.7 2.7 0 0 1 0 3.8l-.9.9Z'
      fillRule='evenodd'
    />
  </>
))

export const PhoneIcon = /* @__PURE__ */ createIcon('sgi-icon--phone sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M10.6 3.8h2.8a1.1 1.1 0 0 1 0 2.2h-2.8a1.1 1.1 0 0 1 0-2.2ZM9.9 18h4.2a1.1 1.1 0 0 1 0 2.2H9.9a1.1 1.1 0 0 1 0-2.2Z'
    />
    <path
      fillRule='evenodd'
      d='M8.4 1.6h7.2A3.4 3.4 0 0 1 19 5v14a3.4 3.4 0 0 1-3.4 3.4H8.4A3.4 3.4 0 0 1 5 19V5a3.4 3.4 0 0 1 3.4-3.4ZM10.6 3.8h2.8a1.1 1.1 0 0 1 0 2.2h-2.8a1.1 1.1 0 0 1 0-2.2ZM9.9 18h4.2a1.1 1.1 0 0 1 0 2.2H9.9a1.1 1.1 0 0 1 0-2.2Z'
    />
  </>
))

export const PinIcon = /* @__PURE__ */ createIcon('sgi-icon--pin sgi-hop', () => (
  <>
    <g transform='rotate(35 12 12)'>
      <path
        className='sgi-back'
        d='M8.5 2h7c.8 0 1.4.6 1.4 1.4 0 .7-.5 1.2-1.1 1.4l.6 5c1.7.9 2.8 2.2 3.1 3.9.1.8-.5 1.5-1.3 1.5H5.8c-.8 0-1.4-.7-1.3-1.5.3-1.7 1.4-3 3.1-3.9l.6-5c-.6-.2-1.1-.7-1.1-1.4C7.1 2.6 7.7 2 8.5 2Z'
        fillRule='evenodd'
      />
      <path
        d='M12 16v5.5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.5'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const PinnedIcon = /* @__PURE__ */ createIcon('sgi-icon--pinned sgi-hop', () => (
  <>
    <g transform='rotate(35 12 12)'>
      <path
        d='M8.5 2h7c.8 0 1.4.6 1.4 1.4 0 .7-.5 1.2-1.1 1.4l.6 5c1.7.9 2.8 2.2 3.1 3.9.1.8-.5 1.5-1.3 1.5H5.8c-.8 0-1.4-.7-1.3-1.5.3-1.7 1.4-3 3.1-3.9l.6-5c-.6-.2-1.1-.7-1.1-1.4C7.1 2.6 7.7 2 8.5 2Z'
        fillRule='evenodd'
      />
      <path
        className='sgi-back'
        d='M12 16.5v5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.5'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const PlayIcon = /* @__PURE__ */ createIcon('sgi-icon--play', () => (
  <path
    d='M5.5 5c0-2 2.2-3.2 3.9-2.2l11.1 7c1.6 1 1.6 3.4 0 4.4l-11.1 7c-1.7 1-3.9-.2-3.9-2.2Z'
    fillRule='evenodd'
  />
))

export const PluginsIcon = /* @__PURE__ */ createIcon('sgi-icon--plugins sgi-rumble', () => (
  <>
    <path
      d='M9.9 2.2c1.7 0 2.9 1.2 2.9 2.7 0 .5-.1.9-.3 1.3-.2.4 0 .8.5.8h2.5c.9 0 1.5.7 1.5 1.5V11c0 .5.4.7.8.5.4-.2.8-.3 1.3-.3 1.5 0 2.7 1.2 2.7 2.9S20.6 17 19.1 17c-.5 0-.9-.1-1.3-.3-.4-.2-.8 0-.8.5v3c0 .9-.7 1.6-1.6 1.6h-2.6c-.5 0-.7-.4-.5-.8.2-.4.3-.8.3-1.2 0-1.4-1.2-2.4-2.7-2.4s-2.7 1-2.7 2.4c0 .4.1.8.3 1.2.2.4 0 .8-.5.8H4.4c-.9 0-1.6-.7-1.6-1.6V8.5C2.8 7.7 3.5 7 4.4 7h2.4c.5 0 .7-.4.5-.8-.2-.4-.3-.8-.3-1.3 0-1.5 1.2-2.7 2.9-2.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back sgi-twinkle'
      d='M19 1.2Q20 4.2 23 5.2Q20 6.2 19 9.2Q18 6.2 15 5.2Q18 4.2 19 1.2Z'
      fillRule='evenodd'
    />
  </>
))

export const PlusIcon = /* @__PURE__ */ createIcon('sgi-icon--plus', () => (
  <path
    d='M12 4.5v15M4.5 12h15'
    fill='none'
    stroke='currentColor'
    strokeWidth='3.2'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const PricesIcon = /* @__PURE__ */ createIcon('sgi-icon--prices sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M3.5 3.5v13a4 4 0 0 0 4 4h13'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M8 14.5 11.5 10l3.3 3 5.2-7'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const QuoteIcon = /* @__PURE__ */ createIcon('sgi-icon--quote sgi-hop', () => (
  <>
    <path
      d='M9.5 5c.8 0 1.3.8.9 1.5-.7 1.2-1.2 2.3-1.4 3.5a4.7 4.7 0 1 1-6.5 4.4C2.5 10 5 6.7 8.9 5.1Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M20.5 5c.8 0 1.3.8.9 1.5-.7 1.2-1.2 2.3-1.4 3.5a4.7 4.7 0 1 1-6.5 4.4c0-4.4 2.5-7.7 6.4-9.3Z'
      fillRule='evenodd'
    />
  </>
))

export const RaceIcon = /* @__PURE__ */ createIcon('sgi-icon--race', id => (
  <>
    <mask id={id}>
      <path
        d='M7.6 5.2Q7.6 4 8.8 3.44C10.73 2.62 12.67 3.05 14.6 4C16.53 4.95 18.47 5.38 20.4 4.56Q21.6 4 21.6 5.2L21.6 14.2Q21.6 15.4 20.4 15.96C18.47 16.78 16.53 16.35 14.6 15.4C12.67 14.45 10.73 14.02 8.8 14.84Q7.6 15.4 7.6 14.2Z'
        fill='#fff'
      />
    </mask>
    <path
      d='M4.4 3.6v17.6'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <g className='sgi-wave'>
      <g mask={`url(#${id})`}>
        <path d='M7.6 4C9.16 3.23 10.71 2.66 12.27 3.05L12.27 6.85C10.71 6.46 9.16 7.03 7.6 7.8ZM7.6 11.6C9.16 10.83 10.71 10.26 12.27 10.65L12.27 14.45C10.71 14.06 9.16 14.63 7.6 15.4ZM12.27 6.85C13.82 7.23 15.38 8.37 16.93 8.75L16.93 12.55C15.38 12.17 13.82 11.03 12.27 10.65ZM16.93 4.95C18.49 5.34 20.04 4.77 21.6 4L21.6 7.8C20.04 8.57 18.49 9.14 16.93 8.75ZM16.93 12.55C18.49 12.94 20.04 12.37 21.6 11.6L21.6 15.4C20.04 16.17 18.49 16.74 16.93 16.35Z' />
        <path
          className='sgi-back'
          d='M7.6 7.8C9.16 7.03 10.71 6.46 12.27 6.85L12.27 10.65C10.71 10.26 9.16 10.83 7.6 11.6ZM12.27 3.05C13.82 3.43 15.38 4.57 16.93 4.95L16.93 8.75C15.38 8.37 13.82 7.23 12.27 6.85ZM12.27 10.65C13.82 11.03 15.38 12.17 16.93 12.55L16.93 16.35C15.38 15.97 13.82 14.83 12.27 14.45ZM16.93 8.75C18.49 9.14 20.04 8.57 21.6 7.8L21.6 11.6C20.04 12.37 18.49 12.94 16.93 12.55Z'
        />
      </g>
    </g>
  </>
))

export const ReactIcon = /* @__PURE__ */ createIcon('sgi-icon--react sgi-hop', () => (
  <path d='M14.23 12.004a2.236 2.236 0 0 1-2.235 2.236 2.236 2.236 0 0 1-2.236-2.236 2.236 2.236 0 0 1 2.235-2.236 2.236 2.236 0 0 1 2.236 2.236zm2.648-10.69c-1.346 0-3.107.96-4.888 2.622-1.78-1.653-3.542-2.602-4.887-2.602-.41 0-.783.093-1.106.278-1.375.793-1.683 3.264-.973 6.365C1.98 8.917 0 10.42 0 12.004c0 1.59 1.99 3.097 5.043 4.03-.704 3.113-.39 5.588.988 6.38.32.187.69.275 1.102.275 1.345 0 3.107-.96 4.888-2.624 1.78 1.654 3.542 2.603 4.887 2.603.41 0 .783-.09 1.106-.275 1.374-.792 1.683-3.263.973-6.365C22.02 15.096 24 13.59 24 12.004c0-1.59-1.99-3.097-5.043-4.032.704-3.11.39-5.587-.988-6.38-.318-.184-.688-.277-1.092-.278zm-.005 1.09v.006c.225 0 .406.044.558.127.666.382.955 1.835.73 3.704-.054.46-.142.945-.25 1.44-.96-.236-2.006-.417-3.107-.534-.66-.905-1.345-1.727-2.035-2.447 1.592-1.48 3.087-2.292 4.105-2.295zm-9.77.02c1.012 0 2.514.808 4.11 2.28-.686.72-1.37 1.537-2.02 2.442-1.107.117-2.154.298-3.113.538-.112-.49-.195-.964-.254-1.42-.23-1.868.054-3.32.714-3.707.19-.09.4-.127.563-.132zm4.882 3.05c.455.468.91.992 1.36 1.564-.44-.02-.89-.034-1.345-.034-.46 0-.915.01-1.36.034.44-.572.895-1.096 1.345-1.565zM12 8.1c.74 0 1.477.034 2.202.093.406.582.802 1.203 1.183 1.86.372.64.71 1.29 1.018 1.946-.308.655-.646 1.31-1.013 1.95-.38.66-.773 1.288-1.18 1.87-.728.063-1.466.098-2.21.098-.74 0-1.477-.035-2.202-.093-.406-.582-.802-1.204-1.183-1.86-.372-.64-.71-1.29-1.018-1.946.303-.657.646-1.313 1.013-1.954.38-.66.773-1.286 1.18-1.868.728-.064 1.466-.098 2.21-.098zm-3.635.254c-.24.377-.48.763-.704 1.16-.225.39-.435.782-.635 1.174-.265-.656-.49-1.31-.676-1.947.64-.15 1.315-.283 2.015-.386zm7.26 0c.695.103 1.365.23 2.006.387-.18.632-.405 1.282-.66 1.933-.2-.39-.41-.783-.64-1.174-.225-.392-.465-.774-.705-1.146zm3.063.675c.484.15.944.317 1.375.498 1.732.74 2.852 1.708 2.852 2.476-.005.768-1.125 1.74-2.857 2.475-.42.18-.88.342-1.355.493-.28-.958-.646-1.956-1.1-2.98.45-1.017.81-2.01 1.085-2.964zm-13.395.004c.278.96.645 1.957 1.1 2.98-.45 1.017-.812 2.01-1.086 2.964-.484-.15-.944-.318-1.37-.5-1.732-.737-2.852-1.706-2.852-2.474 0-.768 1.12-1.742 2.852-2.476.42-.18.88-.342 1.356-.494zm11.678 4.28c.265.657.49 1.312.676 1.948-.64.157-1.316.29-2.016.39.24-.375.48-.762.705-1.158.225-.39.435-.788.636-1.18zm-9.945.02c.2.392.41.783.64 1.175.23.39.465.772.705 1.143-.695-.102-1.365-.23-2.006-.386.18-.63.406-1.282.66-1.933zM17.92 16.32c.112.493.2.968.254 1.423.23 1.868-.054 3.32-.714 3.708-.147.09-.338.128-.563.128-1.012 0-2.514-.807-4.11-2.28.686-.72 1.37-1.536 2.02-2.44 1.107-.118 2.154-.3 3.113-.54zm-11.83.01c.96.234 2.006.415 3.107.532.66.905 1.345 1.727 2.035 2.446-1.595 1.483-3.092 2.295-4.11 2.295-.22-.005-.406-.05-.553-.132-.666-.38-.955-1.834-.73-3.703.054-.46.142-.944.25-1.438zm4.56.64c.44.02.89.034 1.345.034.46 0 .915-.01 1.36-.034-.44.572-.895 1.095-1.345 1.565-.455-.47-.91-.993-1.36-1.565z' />
))

export const ReceiptIcon = /* @__PURE__ */ createIcon('sgi-icon--receipt sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M5 2h14c.6 0 1 .4 1 1v18.2c0 .7-.8 1-1.3.6L16.5 20l-2.2 1.8a1 1 0 0 1-1.3 0L12 21l-1 .8a1 1 0 0 1-1.3 0L7.5 20l-2.2 1.8c-.5.4-1.3.1-1.3-.6V3c0-.6.4-1 1-1Z'
      fillRule='evenodd'
    />
    <path
      d='M8 7.5h8M8 12h8'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const RefreshIcon = /* @__PURE__ */ createIcon('sgi-icon--refresh', () => (
  <>
    <g className='sgi-spin'>
      <path
        d='M4 11a8.2 8.2 0 0 1 14.6-4l1.9 2.2M20.5 4v5.2h-5.2'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <path
        className='sgi-back'
        d='M20 13a8.2 8.2 0 0 1-14.6 4l-1.9-2.2M3.5 20v-5.2h5.2'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const RefundIcon = /* @__PURE__ */ createIcon('sgi-icon--refund sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M5 2h14c.6 0 1 .4 1 1v18.2c0 .7-.8 1-1.3.6L16.5 20l-2.2 1.8a1 1 0 0 1-1.3 0L12 21l-1 .8a1 1 0 0 1-1.3 0L7.5 20l-2.2 1.8c-.5.4-1.3.1-1.3-.6V3c0-.6.4-1 1-1Z'
      fillRule='evenodd'
    />
    <path
      d='M10.3 6.5 7.5 9.3l2.8 2.8M8 9.3h5.3a3 3 0 0 1 0 6'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ResetIcon = /* @__PURE__ */ createIcon('sgi-icon--reset sgi-unwind', () => (
  <path
    d='M4 9.5A8.5 8.5 0 1 1 3.7 14M3.7 4v5.7h5.7'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.8'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const RobotIcon = /* @__PURE__ */ createIcon('sgi-icon--robot sgi-rumble', id => (
  <>
    <path
      className='sgi-back'
      d='M10.3 2.7a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0ZM11.01 4.3h1.98a0.01 0.01 0 0 1 0.01 0.01v2.18a0.01 0.01 0 0 1 -0.01 0.01h-1.98a0.01 0.01 0 0 1 -0.01 -0.01v-2.18a0.01 0.01 0 0 1 0.01 -0.01Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M2.4 11h0.3a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1 -1.5 1.5h-0.3a1.5 1.5 0 0 1 -1.5 -1.5v-2.5a1.5 1.5 0 0 1 1.5 -1.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M21.3 11h0.3a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1 -1.5 1.5h-0.3a1.5 1.5 0 0 1 -1.5 -1.5v-2.5a1.5 1.5 0 0 1 1.5 -1.5Z'
      fillRule='evenodd'
    />
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path d='M7.1 12.5a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0Z' strokeWidth='0' />
        <path d='M13.5 12.5a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0Z' strokeWidth='0' />
        <path
          d='M9.5 17h5'
          fill='none'
          strokeWidth='1.9'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M9 6.5h6a4 4 0 0 1 4 4v6.5a4 4 0 0 1 -4 4h-6a4 4 0 0 1 -4 -4v-6.5a4 4 0 0 1 4 -4Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const RocketIcon = /* @__PURE__ */ createIcon('sgi-icon--rocket', () => (
  <>
    <g className='sgi-rise'>
      <g transform='rotate(40 12 12)'>
        <path
          className='sgi-back'
          d='M7 11.5 4 14.5c-.5.5-.7 1.1-.7 1.8v2.5c0 .8.9 1.2 1.5.7L7.5 17ZM17 11.5l3 3c.5.5.7 1.1.7 1.8v2.5c0 .8-.9 1.2-1.5.7L16.5 17Z'
          fillRule='evenodd'
        />
        <path
          d='M12.9 1.4C15.6 3.3 17.2 6.3 17.2 9.7V15.5a2 2 0 0 1-2 2H8.8a2 2 0 0 1-2-2V9.7c0-3.4 1.6-6.4 4.3-8.3a1.6 1.6 0 0 1 1.8 0ZM9.9 9a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z'
          fillRule='evenodd'
        />
        <path className='sgi-back' d='M9.5 19h5l-1.7 3.7a.9.9 0 0 1-1.6 0Z' fillRule='evenodd' />
      </g>
    </g>
  </>
))

export const RssIcon = /* @__PURE__ */ createIcon('sgi-icon--rss sgi-hop', () => (
  <>
    <path d='M2.8 18.5a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0Z' fillRule='evenodd' />
    <path
      d='M4 11a9 9 0 0 1 9 9'
      fill='none'
      stroke='currentColor'
      strokeWidth='3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M4 4.5A15.5 15.5 0 0 1 19.5 20'
      fill='none'
      stroke='currentColor'
      strokeWidth='3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const SackIcon = /* @__PURE__ */ createIcon('sgi-icon--sack sgi-hop', () => (
  <>
    <path
      d='M8.5 7.5h7c3.3 2 5.5 5.7 5.5 9.2 0 3.3-2 5.3-5.3 5.3H8.3C5 22 3 20 3 16.7c0-3.5 2.2-7.2 5.5-9.2ZM9.8 12.7h4.4l1.6 2L12 19.2l-3.8-4.5Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M8.2 2.3c1.2.8 2.6.8 3.8-.1 1.2.9 2.6.9 3.8.1.7-.4 1.5.2 1.3 1L16.3 6H7.7l-.8-2.7c-.2-.8.6-1.4 1.3-1Z'
      fillRule='evenodd'
    />
  </>
))

export const SackInIcon = /* @__PURE__ */ createIcon('sgi-icon--sack-in', () => (
  <>
    <g className='sgi-drop'>
      <path
        d='M12 1.8v8.7M8.3 7.5 12 11l3.7-3.5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
    <path
      className='sgi-back'
      d='M7.2 8.5 5.5 10C3.9 12 3 14.5 3 16.7 3 20 5 22 8.3 22h7.4c3.3 0 5.3-2 5.3-5.3 0-2.2-.9-4.7-2.5-6.7l-1.7-1.5-3.6 3.7c-.7.7-1.7.7-2.4 0Z'
      fillRule='evenodd'
    />
  </>
))

export const SackOutIcon = /* @__PURE__ */ createIcon('sgi-icon--sack-out', () => (
  <>
    <path
      className='sgi-back'
      d='M7.2 9.5 5.5 11C3.9 13 3 14.5 3 16.7 3 20 5 22 8.3 22h7.4c3.3 0 5.3-2 5.3-5.3 0-2.2-.9-3.7-2.5-5.7l-1.7-1.5h-2.3v4.7a2.5 2.5 0 0 1-5 0V9.5Z'
      fillRule='evenodd'
    />
    <g className='sgi-rise'>
      <path
        d='M12 13.5V3M8 6.5l4-4 4 4'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const SearchIcon = /* @__PURE__ */ createIcon('sgi-icon--search sgi-tilt', () => (
  <>
    <path
      d='M3.2 11a7.8 7.8 0 1 0 15.6 0a7.8 7.8 0 1 0 -15.6 0Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
    />
    <path
      d='M17 17 20.2 20.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='3.4'
      strokeLinecap='round'
    />
  </>
))

export const SelectedIcon = /* @__PURE__ */ createIcon('sgi-icon--selected sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M7.3 12.4 10.7 15.8 16.8 8.8'
          fill='none'
          strokeWidth='2.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M7.5 2.5h9a5 5 0 0 1 5 5v9a5 5 0 0 1 -5 5h-9a5 5 0 0 1 -5 -5v-9a5 5 0 0 1 5 -5Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const SendIcon = /* @__PURE__ */ createIcon('sgi-icon--send', () => (
  <>
    <g className='sgi-nudge'>
      <path
        d='M3.3 3.5 20.7 10.6c1.3.5 1.3 2.3 0 2.8L3.3 20.5c-1.1.5-2.3-.6-1.9-1.8L3.5 13.2H11a1.2 1.2 0 0 0 0-2.4H3.5L1.4 5.3C1 4.1 2.2 3 3.3 3.5Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const ServerIcon = /* @__PURE__ */ createIcon('sgi-icon--server sgi-hop', () => (
  <>
    <path
      d='M5.2 2.6h13.6a3 3 0 0 1 3 3v2.6a3 3 0 0 1-3 3H5.2a3 3 0 0 1-3-3v-2.6a3 3 0 0 1 3-3ZM6.8 5.5a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 0 0 0-2.8Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M5.2 12.8h13.6a3 3 0 0 1 3 3v2.6a3 3 0 0 1-3 3H5.2a3 3 0 0 1-3-3v-2.6a3 3 0 0 1 3-3ZM6.8 15.700000000000001a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 0 0 0-2.8Z'
      fillRule='evenodd'
    />
  </>
))

export const SettingsIcon = /* @__PURE__ */ createIcon('sgi-icon--settings', () => (
  <>
    <g className='sgi-spin'>
      <path
        d='M9.90 4.90L10.80 2.00L13.20 2.00L14.10 4.90L15.54 5.49L18.22 4.08L19.92 5.78L18.51 8.46L19.10 9.90L22.00 10.80L22.00 13.20L19.10 14.10L18.51 15.54L19.92 18.22L18.22 19.92L15.54 18.51L14.10 19.10L13.20 22.00L10.80 22.00L9.90 19.10L8.46 18.51L5.78 19.92L4.08 18.22L5.49 15.54L4.90 14.10L2.00 13.20L2.00 10.80L4.90 9.90L5.49 8.46L4.08 5.78L5.78 4.08L8.46 5.49ZM6.1 12a5.9 5.9 0 1 0 11.8 0a5.9 5.9 0 1 0 -11.8 0Z'
        fillRule='evenodd'
        stroke='currentColor'
        strokeWidth='1.2'
        strokeLinejoin='round'
      />
      <path
        className='sgi-back'
        d='M6.7 12a5.3 5.3 0 1 0 10.6 0a5.3 5.3 0 1 0 -10.6 0ZM9.6 12a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const ShieldIcon = /* @__PURE__ */ createIcon('sgi-icon--shield sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M10.9 1.9a3 3 0 0 1 2.2 0l6.5 2.5c1 .4 1.7 1.3 1.7 2.4v4.7c0 5-3.4 8.7-8.3 10.6a2.8 2.8 0 0 1-2 0C6.1 20.2 2.7 16.5 2.7 11.5V6.8c0-1.1.7-2 1.7-2.4Z'
      fillRule='evenodd'
    />
    <path
      d='M9.5 10.5h5a2 2 0 0 1 2 2v2.7a2 2 0 0 1 -2 2h-5a2 2 0 0 1 -2 -2v-2.7a2 2 0 0 1 2 -2Z'
      fillRule='evenodd'
    />
    <path
      d='M9.7 10.5V9a2.3 2.3 0 0 1 4.6 0v1.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const ShuffleIcon = /* @__PURE__ */ createIcon('sgi-icon--shuffle', () => (
  <>
    <path
      className='sgi-back'
      d='M2.8 17.5h2.4c1.9 0 3.2-.9 4.2-2.4M14 8.7c1-1.4 2.3-2.2 4-2.2h2.7M18 3.3l3.2 3.2L18 9.7'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M2.8 6.5h2.4c5.8 0 5.6 11 12.8 11h2.7M18 14.3l3.2 3.2-3.2 3.2'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const SidebarIcon = /* @__PURE__ */ createIcon('sgi-icon--sidebar sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M10.3 3.5H18A3.5 3.5 0 0 1 21.5 7v10a3.5 3.5 0 0 1-3.5 3.5h-7.7Z'
      fillRule='evenodd'
    />
    <path
      d='M8.5 4.8H7A2.7 2.7 0 0 0 4.3 7.5v9A2.7 2.7 0 0 0 7 19.2h1.5Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const SidebarFullIcon = /* @__PURE__ */ createIcon('sgi-icon--sidebar-full sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M10.3 3.5H18A3.5 3.5 0 0 1 21.5 7v10a3.5 3.5 0 0 1-3.5 3.5h-7.7Z'
      fillRule='evenodd'
    />
    <path d='M8.5 3.5H6.5A3.5 3.5 0 0 0 3 7v10a3.5 3.5 0 0 0 3.5 3.5h2Z' fillRule='evenodd' />
  </>
))

export const SignInIcon = /* @__PURE__ */ createIcon('sgi-icon--sign-in', () => (
  <>
    <path
      className='sgi-back'
      d='M11.5 2.5h6A3.5 3.5 0 0 1 21 6v12a3.5 3.5 0 0 1-3.5 3.5h-6A3.5 3.5 0 0 1 8 18v-1.8h.3l.7.7a2.7 2.7 0 0 0 3.8 0l3-3a2.7 2.7 0 0 0 0-3.8l-3-3a2.7 2.7 0 0 0-3.8 0l-.7.7H8V6a3.5 3.5 0 0 1 3.5-3.5Z'
      fillRule='evenodd'
    />
    <g className='sgi-nudge'>
      <path
        d='M3 12h10.5M10.5 8.5 14 12l-3.5 3.5'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.6'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const SignOutIcon = /* @__PURE__ */ createIcon('sgi-icon--sign-out', () => (
  <>
    <path
      className='sgi-back'
      d='M6.5 2.5h6A3.5 3.5 0 0 1 16 6v1.8h-4.5a4.2 4.2 0 0 0 0 8.4H16V18a3.5 3.5 0 0 1-3.5 3.5h-6A3.5 3.5 0 0 1 3 18V6a3.5 3.5 0 0 1 3.5-3.5Z'
      fillRule='evenodd'
    />
    <g className='sgi-nudge'>
      <path
        d='M11.5 12h9.5M17.3 8l4 4-4 4'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const SlashIcon = /* @__PURE__ */ createIcon('sgi-icon--slash', () => (
  <path
    d='M15.8 4 8.2 20'
    fill='none'
    stroke='currentColor'
    strokeWidth='3.2'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const SlidersIcon = /* @__PURE__ */ createIcon('sgi-icon--sliders', () => (
  <>
    <path
      className='sgi-back'
      d='M4 6.5h16M4 12h16M4 17.5h16'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path className='sgi-slide-a' d='M12.5 6.5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z' fillRule='evenodd' />
    <path className='sgi-slide-b' d='M5 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z' fillRule='evenodd' />
    <path className='sgi-slide-c' d='M11 17.5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z' fillRule='evenodd' />
  </>
))

export const SortIcon = /* @__PURE__ */ createIcon('sgi-icon--sort', () => (
  <>
    <path
      d='M8 19.5V5M3.8 9 8 4.5 12.2 9'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M16 4.5V19M11.8 15 16 19.5 20.2 15'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const SortByIcon = /* @__PURE__ */ createIcon('sgi-icon--sort-by', () => (
  <>
    <path
      className='sgi-back'
      d='M18 5v13.5M14.2 15 18 19l3.8-4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M3 6h9.5M3 12h7M3 18h4.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const SparklesIcon = /* @__PURE__ */ createIcon('sgi-icon--sparkles', () => (
  <>
    <path
      d='M10 3.7Q12.6 10.6 19.5 13.2Q12.6 15.8 10 22.7Q7.4 15.8 0.5 13.2Q7.4 10.6 10 3.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back sgi-twinkle'
      d='M19 0.4Q20.2 3.7 23.5 4.9Q20.2 6.1 19 9.4Q17.8 6.1 14.5 4.9Q17.8 3.7 19 0.4Z'
      fillRule='evenodd'
    />
  </>
))

export const StarIcon = /* @__PURE__ */ createIcon('sgi-icon--star sgi-tilt', () => (
  <path
    d='M10.5 2.8c.6-1.3 2.4-1.3 3 0l2 4.2c.2.5.7.9 1.3.9l4.6.6c1.4.2 2 1.9.9 2.9l-3.3 3.2c-.4.4-.6 1-.5 1.5l.8 4.5c.3 1.4-1.2 2.5-2.4 1.8l-4.1-2.2a1.7 1.7 0 0 0-1.6 0l-4.1 2.2c-1.2.7-2.7-.4-2.4-1.8l.8-4.5c.1-.5-.1-1.1-.5-1.5L1.7 11.4c-1.1-1-.5-2.7.9-2.9l4.6-.6c.6 0 1.1-.4 1.3-.9Z'
    fillRule='evenodd'
  />
))

export const StarEmptyIcon = /* @__PURE__ */ createIcon('sgi-icon--star-empty sgi-tilt', () => (
  <path
    className='sgi-back'
    d='M10.5 2.8c.6-1.3 2.4-1.3 3 0l2 4.2c.2.5.7.9 1.3.9l4.6.6c1.4.2 2 1.9.9 2.9l-3.3 3.2c-.4.4-.6 1-.5 1.5l.8 4.5c.3 1.4-1.2 2.5-2.4 1.8l-4.1-2.2a1.7 1.7 0 0 0-1.6 0l-4.1 2.2c-1.2.7-2.7-.4-2.4-1.8l.8-4.5c.1-.5-.1-1.1-.5-1.5L1.7 11.4c-1.1-1-.5-2.7.9-2.9l4.6-.6c.6 0 1.1-.4 1.3-.9Z'
    fillRule='evenodd'
  />
))

export const StatisticsIcon = /* @__PURE__ */ createIcon('sgi-icon--statistics', () => (
  <>
    <path
      className='sgi-back sgi-grow-1'
      d='M4.2 12.5h1.6a1.7 1.7 0 0 1 1.7 1.7v5.6a1.7 1.7 0 0 1 -1.7 1.7h-1.6a1.7 1.7 0 0 1 -1.7 -1.7v-5.6a1.7 1.7 0 0 1 1.7 -1.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back sgi-grow-2'
      d='M11.2 8h1.6a1.7 1.7 0 0 1 1.7 1.7v10.1a1.7 1.7 0 0 1 -1.7 1.7h-1.6a1.7 1.7 0 0 1 -1.7 -1.7v-10.1a1.7 1.7 0 0 1 1.7 -1.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-grow-3'
      d='M18.2 3h1.6a1.7 1.7 0 0 1 1.7 1.7v15.1a1.7 1.7 0 0 1 -1.7 1.7h-1.6a1.7 1.7 0 0 1 -1.7 -1.7v-15.1a1.7 1.7 0 0 1 1.7 -1.7Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-twinkle'
      d='M5.6 2Q6.08 5.12 9.2 5.6Q6.08 6.08 5.6 9.2Q5.12 6.08 2 5.6Q5.12 5.12 5.6 2Z'
      fillRule='evenodd'
    />
  </>
))

export const SteamIcon = /* @__PURE__ */ createIcon('sgi-icon--steam sgi-hop', () => (
  <path d='M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z' />
))

export const SteamCardExchangeIcon = /* @__PURE__ */ createIcon(
  'sgi-icon--steam-card-exchange sgi-hop',
  () => (
    <path d='M2 2.2h5.8l6.7 6.2-6.7 6.3H2l6.7-6.3ZM22 9.4h-5.8l-6.8 6.2 6.8 6.2H22l-6.7-6.2Z' />
  ),
)

export const SteamdbIcon = /* @__PURE__ */ createIcon('sgi-icon--steamdb sgi-hop', () => (
  <path d='M11.981 0C5.72 0 .581 2.231.02 5.081l6.675 1.257c.544-.17 1.162-.244 1.8-.244l3.131-1.875c-.037-.469.244-.956.881-1.35.9-.581 2.307-.9 3.732-.9a8.582 8.582 0 012.812.412c2.1.713 2.569 2.082 1.069 3.057-.956.618-2.494.937-4.013.9l-4.125 1.48c-.037.3-.243.582-.637.845-1.106.712-3.263.88-4.8.356-.675-.225-1.125-.563-1.313-.9L.47 7.2c.431.675 1.125 1.294 2.025 1.838C.938 9.938 0 11.062 0 12.28c0 1.2.9 2.307 2.419 3.206C.9 16.37 0 17.476 0 18.675 0 21.619 5.363 24 12 24c6.619 0 12-2.381 12-5.325 0-1.2-.9-2.306-2.419-3.188C23.1 14.588 24 13.482 24 12.282c0-1.219-.938-2.362-2.512-3.262 1.556-.956 2.493-2.138 2.493-3.413 0-3.093-5.381-5.606-12-5.606zm4.275 2.663c-.975.018-1.912.225-2.512.618-1.031.675-.713 1.594.712 2.082 1.425.487 3.394.337 4.425-.338 1.032-.675.713-1.594-.712-2.062a6.376 6.376 0 00-1.913-.282zm.057.318c1.387 0 2.493.525 2.493 1.163 0 .637-1.106 1.162-2.493 1.162-1.388 0-2.494-.525-2.494-1.162 0-.638 1.106-1.163 2.494-1.163zM8.493 6.45c-.3.019-.58.038-.862.075l1.707.319a2.03.94 0 11-1.52 1.744l-1.668-.32c.188.17.45.32.806.45 1.2.413 2.888.282 3.75-.28.863-.563.6-1.35-.6-1.744-.487-.169-1.068-.244-1.612-.244zm11.944 3.113v1.743c0 2.063-3.787 3.732-8.437 3.732-4.669 0-8.437-1.67-8.437-3.732V9.581c2.156.994 5.137 1.613 8.418 1.613 3.3 0 6.3-.619 8.475-1.631zm0 6.487v1.65c0 2.063-3.787 3.731-8.437 3.731-4.669 0-8.437-1.668-8.437-3.731v-1.65c2.175.956 5.137 1.538 8.437 1.538s6.281-.582 8.438-1.538z' />
))

export const StopIcon = /* @__PURE__ */ createIcon('sgi-icon--stop', () => (
  <path
    d='M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4v-8a4 4 0 0 1 4 -4Z'
    fillRule='evenodd'
  />
))

export const StripeIcon = /* @__PURE__ */ createIcon('sgi-icon--stripe sgi-hop', () => (
  <path d='M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z' />
))

export const SuccessIcon = /* @__PURE__ */ createIcon('sgi-icon--success sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M7.3 12.4 10.7 15.8 16.8 8.8'
          fill='none'
          strokeWidth='2.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path d='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z' fillRule='evenodd' />
    </g>
  </>
))

export const SunIcon = /* @__PURE__ */ createIcon('sgi-icon--sun sgi-tilt', () => (
  <>
    <path d='M6.7 12a5.3 5.3 0 1 0 10.6 0a5.3 5.3 0 1 0 -10.6 0Z' fillRule='evenodd' />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(0 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(45 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(90 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(135 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(180 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(225 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(270 12 12)'
    />
    <rect
      className='sgi-back'
      x='10.7'
      y='.800'
      width='2.6'
      height='4'
      rx='1.3'
      transform='rotate(315 12 12)'
    />
  </>
))

export const SupportIcon = /* @__PURE__ */ createIcon('sgi-icon--support sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M4.2 13v-1.5a7.8 7.8 0 0 1 15.6 0V13'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M4.5 12h0.8a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1 -2.5 2.5h-0.8a2.5 2.5 0 0 1 -2.5 -2.5v-3a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      d='M18.7 12h0.8a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1 -2.5 2.5h-0.8a2.5 2.5 0 0 1 -2.5 -2.5v-3a2.5 2.5 0 0 1 2.5 -2.5Z'
      fillRule='evenodd'
    />
    <path
      d='M19.5 19.5c0 1.7-1.7 2.5-3.5 2.5h-2.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const TagIcon = /* @__PURE__ */ createIcon('sgi-icon--tag sgi-ring', () => (
  <path
    d='M3 5.5A2.5 2.5 0 0 1 5.5 3h6.3c.8 0 1.6.3 2.2.9l7.1 7.1a3 3 0 0 1 0 4.2l-5.9 5.9a3 3 0 0 1-4.2 0l-7.1-7.1c-.6-.6-.9-1.4-.9-2.2ZM6.3 8.2a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z'
    fillRule='evenodd'
  />
))

export const TagOffIcon = /* @__PURE__ */ createIcon('sgi-icon--tag-off sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M3 2.5 21.5 21'
          fill='none'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path d='M8.19 8.2a0.01 0.01 0 1 0 0.02 0a0.01 0.01 0 1 0 -0.02 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M3 5.5A2.5 2.5 0 0 1 5.5 3h6.3c.8 0 1.6.3 2.2.9l7.1 7.1a3 3 0 0 1 0 4.2l-5.9 5.9a3 3 0 0 1-4.2 0l-7.1-7.1c-.6-.6-.9-1.4-.9-2.2Z'
        fillRule='evenodd'
      />
    </g>
    <path
      d='M4 4.8 19.5 20.3'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const TerminalIcon = /* @__PURE__ */ createIcon('sgi-icon--terminal sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M5.5 3h13a4 4 0 0 1 4 4v10a4 4 0 0 1 -4 4h-13a4 4 0 0 1 -4 -4v-10a4 4 0 0 1 4 -4Z'
      fillRule='evenodd'
    />
    <path
      d='M6.5 8.5 10 12l-3.5 3.5M12.5 16h5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const TocIcon = /* @__PURE__ */ createIcon('sgi-icon--toc', () => (
  <>
    <path
      d='M4 6h16M4 18h9'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-back'
      d='M4 12h13'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.7'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const TrashIcon = /* @__PURE__ */ createIcon('sgi-icon--trash', id => (
  <>
    <g className='sgi-lid'>
      <path
        d='M9.3 1.8h5.4c.7 0 1.3.6 1.3 1.3V4h4a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3h4v-.9c0-.7.6-1.3 1.3-1.3Z'
        fillRule='evenodd'
      />
    </g>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M9.7 12.5v5.5M14.3 12.5v5.5'
          fill='none'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        className='sgi-back'
        d='M4.8 8.7h14.4l-.8 10.1a3.5 3.5 0 0 1-3.5 3.2H9.1a3.5 3.5 0 0 1-3.5-3.2Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const TrendIcon = /* @__PURE__ */ createIcon('sgi-icon--trend', () => (
  <path
    d='M3.5 17.5 9 11.5l4 3.5 7-8.5M14.5 5.5H20.5v6'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.8'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const TrophyIcon = /* @__PURE__ */ createIcon('sgi-icon--trophy sgi-rumble', () => (
  <>
    <path
      className='sgi-back'
      d='M5.6 4.5H3.2c-.8 0-1.4.6-1.4 1.4 0 3.5 1.9 5.9 5 6.4l-.6-2.1C4.7 9.6 4 8.4 3.9 6.6h1.7ZM18.4 4.5h2.4c.8 0 1.4.6 1.4 1.4 0 3.5-1.9 5.9-5 6.4l.6-2.1c1.5-.6 2.2-1.8 2.3-3.6h-1.7Z'
      fillRule='evenodd'
    />
    <path
      d='M8 2h8c.8 0 1.4.6 1.4 1.4v5.3c0 3.4-1.7 5.7-4.2 6.3v2.5h-2.4V15c-2.5-.6-4.2-2.9-4.2-6.3V3.4C6.6 2.6 7.2 2 8 2ZM12 4.6L12.91 6.65L15.14 6.88L13.47 8.38L13.94 10.57L12 9.45L10.06 10.57L10.53 8.38L8.86 6.88L11.09 6.65Z'
      fillRule='evenodd'
    />
    <path
      d='M7.9 18.5h8.2a1.5 1.5 0 0 1 1.5 1.5v0.5a1.5 1.5 0 0 1 -1.5 1.5h-8.2a1.5 1.5 0 0 1 -1.5 -1.5v-0.5a1.5 1.5 0 0 1 1.5 -1.5Z'
      fillRule='evenodd'
    />
  </>
))

export const UndoIcon = /* @__PURE__ */ createIcon('sgi-icon--undo', () => (
  <path
    d='M8.5 4 3.5 9l5 5M4 9h10.5a5.5 5.5 0 0 1 0 11H9'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.8'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const UpdateIcon = /* @__PURE__ */ createIcon('sgi-icon--update', () => (
  <>
    <path
      className='sgi-back'
      d='M2.2 12a9.8 9.8 0 1 0 19.6 0a9.8 9.8 0 1 0 -19.6 0Z'
      fillRule='evenodd'
    />
    <g className='sgi-drop'>
      <path
        d='M12 6.5v10M7.8 12.5 12 16.7l4.2-4.2'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.7'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const UploadIcon = /* @__PURE__ */ createIcon('sgi-icon--upload', () => (
  <>
    <path
      className='sgi-back'
      d='M4 16v1.5A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5V16'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <g className='sgi-rise'>
      <path
        d='M12 15.5V4M6.5 9 12 3.5 17.5 9'
        fill='none'
        stroke='currentColor'
        strokeWidth='3'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </g>
  </>
))

export const UserIcon = /* @__PURE__ */ createIcon('sgi-icon--user sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M1.7 12a10.3 10.3 0 1 0 20.6 0a10.3 10.3 0 1 0 -20.6 0Z'
      fillRule='evenodd'
    />
    <path d='M8.3 9.3a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0 -7.4 0Z' fillRule='evenodd' />
    <path
      d='M12 14.2c3 0 5.5 1.4 6.7 3.6a8.8 8.8 0 0 1-13.4 0c1.2-2.2 3.7-3.6 6.7-3.6Z'
      fillRule='evenodd'
    />
  </>
))

export const UserCheckIcon = /* @__PURE__ */ createIcon('sgi-icon--user-check sgi-hop', () => (
  <>
    <path
      d='M4.8 7.5a4.7 4.7 0 1 0 9.4 0a4.7 4.7 0 1 0 -9.4 0ZM9.5 13.7c4.5 0 7.7 2.5 7.9 6.3 0 1-.7 1.7-1.6 1.7H3.2c-.9 0-1.6-.7-1.6-1.7.2-3.8 3.4-6.3 7.9-6.3Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M16.5 10.5 18.7 12.7 22.5 8.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const UserMinusIcon = /* @__PURE__ */ createIcon('sgi-icon--user-minus sgi-hop', () => (
  <>
    <path
      d='M4.8 7.5a4.7 4.7 0 1 0 9.4 0a4.7 4.7 0 1 0 -9.4 0ZM9.5 13.7c4.5 0 7.7 2.5 7.9 6.3 0 1-.7 1.7-1.6 1.7H3.2c-.9 0-1.6-.7-1.6-1.7.2-3.8 3.4-6.3 7.9-6.3Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M16.1 10.9h6.4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const UserPlusIcon = /* @__PURE__ */ createIcon('sgi-icon--user-plus sgi-hop', () => (
  <>
    <path
      d='M4.8 7.5a4.7 4.7 0 1 0 9.4 0a4.7 4.7 0 1 0 -9.4 0ZM9.5 13.7c4.5 0 7.7 2.5 7.9 6.3 0 1-.7 1.7-1.6 1.7H3.2c-.9 0-1.6-.7-1.6-1.7.2-3.8 3.4-6.3 7.9-6.3Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-back'
      d='M19.3 7.7v6.4M16.1 10.9h6.4'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const UsersIcon = /* @__PURE__ */ createIcon('sgi-icon--users sgi-hop', () => (
  <>
    <path
      className='sgi-back'
      d='M13.9 8.7a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0ZM15.7 13.3c3.8-.6 6.8 1.5 7 5 0 .9-.6 1.5-1.5 1.5h-3.4c0-2.6-.6-4.7-2.1-6.5Z'
      fillRule='evenodd'
    />
    <path
      d='M4.3 7.7a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0 -8.4 0ZM8.5 13.2c4.2 0 7.2 2.4 7.3 6 0 1-.7 1.6-1.6 1.6H2.8c-.9 0-1.6-.6-1.6-1.6.1-3.6 3.1-6 7.3-6Z'
      fillRule='evenodd'
    />
  </>
))

export const VerifiedIcon = /* @__PURE__ */ createIcon('sgi-icon--verified sgi-hop', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M7.9 12.4 10.8 15.3 16.2 9.2'
          fill='none'
          strokeWidth='2.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M8.35 3.18A4.43 4.43 0 0 1 15.65 3.18A4.43 4.43 0 0 1 20.82 8.35A4.43 4.43 0 0 1 20.82 15.65A4.43 4.43 0 0 1 15.65 20.82A4.43 4.43 0 0 1 8.35 20.82A4.43 4.43 0 0 1 3.18 15.65A4.43 4.43 0 0 1 3.18 8.35A4.43 4.43 0 0 1 8.35 3.18Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const VisaIcon = /* @__PURE__ */ createIcon('sgi-icon--visa sgi-hop', () => (
  <path d='M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z' />
))

export const VueIcon = /* @__PURE__ */ createIcon('sgi-icon--vue sgi-hop', () => (
  <path d='M24,1.61H14.06L12,5.16,9.94,1.61H0L12,22.39ZM12,14.08,5.16,2.23H9.59L12,6.41l2.41-4.18h4.43Z' />
))

export const WandIcon = /* @__PURE__ */ createIcon('sgi-icon--wand', () => (
  <>
    <path
      className='sgi-back'
      d='M4 20 13 11'
      fill='none'
      stroke='currentColor'
      strokeWidth='4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M13.3 10.7 15.5 8.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='4'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      className='sgi-twinkle'
      d='M19 0.8Q19.49 4.01 22.7 4.5Q19.49 4.99 19 8.2Q18.51 4.99 15.3 4.5Q18.51 4.01 19 0.8Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-twinkle'
      d='M6.5 2Q6.96 5.04 10 5.5Q6.96 5.96 6.5 9Q6.04 5.96 3 5.5Q6.04 5.04 6.5 2Z'
      fillRule='evenodd'
    />
    <path
      className='sgi-twinkle'
      d='M19 13.2Q19.44 16.06 22.3 16.5Q19.44 16.94 19 19.8Q18.56 16.94 15.7 16.5Q18.56 16.06 19 13.2Z'
      fillRule='evenodd'
    />
  </>
))

export const WarningIcon = /* @__PURE__ */ createIcon('sgi-icon--warning sgi-rumble', id => (
  <>
    <mask id={id}>
      <path d='M-4-4h32v32h-32Z' fill='#fff' />
      <g fill='#000' stroke='#000'>
        <path
          d='M12 9v4.5'
          fill='none'
          strokeWidth='2.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <path d='M10.55 17.2a1.45 1.45 0 1 0 2.9 0a1.45 1.45 0 1 0 -2.9 0Z' strokeWidth='0' />
      </g>
    </mask>
    <g mask={`url(#${id})`}>
      <path
        d='M9.2 3.7c1.2-2.2 4.4-2.2 5.6 0l7.3 13c1.2 2.2-.3 4.8-2.8 4.8H4.7c-2.5 0-4-2.6-2.8-4.8Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const WindowCloseIcon = /* @__PURE__ */ createIcon('sgi-icon--window-close', () => (
  <path
    d='M6 6 18 18M18 6 6 18'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const WindowMaximizeIcon = /* @__PURE__ */ createIcon('sgi-icon--window-maximize', () => (
  <path
    d='M8 4.5h8A3.5 3.5 0 0 1 19.5 8v8a3.5 3.5 0 0 1-3.5 3.5H8A3.5 3.5 0 0 1 4.5 16V8A3.5 3.5 0 0 1 8 4.5Z'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const WindowMinimizeIcon = /* @__PURE__ */ createIcon('sgi-icon--window-minimize', () => (
  <path
    d='M5 12h14'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const WindowRestoreIcon = /* @__PURE__ */ createIcon('sgi-icon--window-restore', () => (
  <>
    <path
      className='sgi-back'
      d='M9.5 4.5H16A3.5 3.5 0 0 1 19.5 8v6.5'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
    <path
      d='M7 8.5h6.5a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5V11A2.5 2.5 0 0 1 7 8.5Z'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.3'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </>
))

export const WindowsIcon = /* @__PURE__ */ createIcon('sgi-icon--windows sgi-hop', () => (
  <path d='M1.5 1.5h10v10h-10ZM12.5 1.5h10v10h-10ZM1.5 12.5h10v10h-10ZM12.5 12.5h10v10h-10Z' />
))

export const WrenchIcon = /* @__PURE__ */ createIcon('sgi-icon--wrench', () => (
  <>
    <g className='sgi-swing'>
      <path
        className='sgi-back'
        d='M12 12 4.8 19.2'
        fill='none'
        stroke='currentColor'
        strokeWidth='4.6'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <path
        d='M15.5 2.2c1-.2 1.5.9.8 1.6l-2 2c-.3.3-.4.7-.3 1.1l.3 1.8c.1.6.6 1 1.2 1.2l1.7.3c.4.1.8 0 1.1-.3l2-2c.7-.7 1.8-.2 1.7.8a6.7 6.7 0 0 1-11.3 4.3A6.7 6.7 0 0 1 15.5 2.2Z'
        fillRule='evenodd'
      />
    </g>
  </>
))

export const XIcon = /* @__PURE__ */ createIcon('sgi-icon--x', () => (
  <path
    d='M6 6 18 18M18 6 6 18'
    fill='none'
    stroke='currentColor'
    strokeWidth='3'
    strokeLinecap='round'
    strokeLinejoin='round'
  />
))

export const YoutubeIcon = /* @__PURE__ */ createIcon('sgi-icon--youtube sgi-hop', () => (
  <path d='M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' />
))
