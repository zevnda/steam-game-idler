import { createMDX } from 'fumadocs-mdx/next'

const withMDX = createMDX()

/** @type {import('next').NextConfig} */
export default withMDX({
  output: 'export',
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
  // A page that isn't ready for the website is called `page.dev.tsx`. It opens in `next dev`, and a build
  // leaves it out. Renaming it to `page.tsx` puts it online.
  pageExtensions: ['tsx', 'ts', ...(process.env.NODE_ENV === 'development' ? ['dev.tsx'] : [])],
  // Stops `next dev` from generating an AGENTS.md file in this package.
  agentRules: false,
  experimental: {
    agentUpgrade: 'security',
  },
})
