import type * as PageTree from 'fumadocs-core/page-tree'
import { TbDeviceGamepad2 } from 'react-icons/tb'
import DocsHeader from './_components/DocsHeader'
import { DocsLayout } from 'fumadocs-ui/layouts/spacious'
import { baseOptions } from '@/lib/layout.shared'
import { source } from '@/lib/source'

interface LayoutProps {
  children: React.ReactNode
}

// The plugin docs are a section of their own, with a switcher at the top of the sidebar. Fumadocs shows
// one for "root" folders, and only the open one's pages. `_content/plugins` is one already
// (`root: true` in its meta.json); this puts everything else in another, without moving any files.
function withSections(tree: PageTree.Root) {
  const isPlugins = (node: PageTree.Node) => node.type === 'folder' && node.root === true
  const app: PageTree.Folder = {
    type: 'folder',
    $id: 'app',
    root: true,
    name: 'Steam Game Idler',
    description: 'Using the app',
    icon: <TbDeviceGamepad2 />,
    children: tree.children.filter(node => !isPlugins(node)),
  }
  return { ...tree, children: [app, ...tree.children.filter(isPlugins)] }
}

export default function Layout({ children }: LayoutProps) {
  const base = baseOptions()

  return (
    // The docs sit inside the marketing shell: the same LandingNav bar as every other page. (Not
    // LandingFooter - its column titles are h2s, which would change every doc's heading outline.)
    // `.docs-shell` sets --fd-banner-height to the bar's height, which Fumadocs' grid reads as its
    // first sticky row, so the sidebar and the page panel sit just under the bar.
    <div className='docs-shell landing'>
      <DocsLayout
        {...base}
        tree={withSections(source.pageTree)}
        themeSwitch={{ enabled: false }}
        // No `links`: Blog, Changelog, GitHub and Discord all live in the LandingNav bar (and its
        // phone menu sheet), so the sidebar's icon-link row only repeated them.
        nav={{
          ...base.nav,
          // The brand lives in the bar now, so the sidebar's title row names the section instead.
          title: <span className='font-semibold tracking-tight'>Documentation</span>,
          url: '/docs',
        }}
        slots={{ header: DocsHeader }}
      >
        {children}
      </DocsLayout>
    </div>
  )
}
