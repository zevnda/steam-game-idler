import type { ComponentProps, ReactNode } from 'react'
import { isValidElement } from 'react'

// Longer than this would squash the columns after it
const MOST_LETTERS = 34

// It calls itself, so TypeScript can't work out what it returns
const textOf: (node: ReactNode) => string = node => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : ''
}

/** A Markdown table's cell. globals.css keeps short ones in the first column on one line. */
export default function TableCell(props: ComponentProps<'td'>) {
  return <td data-short={textOf(props.children).length <= MOST_LETTERS || undefined} {...props} />
}
