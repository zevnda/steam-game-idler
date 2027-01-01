# Icons

SGI's own icons, one SVG each. `pnpm icons` turns them into the components the app (`src/shared/icons`) and the
website (`docs/lib/icons.tsx`) use, so change them here and never there.

- `app/`: used by the app, and available on the website
- `website/`: used by the website and plugins, not by the app
- `brands/`: other companies' logos in their official shape, from [Simple Icons](https://simpleicons.org) (CC0), or the company itself.
  Don't redraw these. `hop` is the only movement they get

`bell-off.svg` becomes `<BellOffIcon />`.

## Plugins

Plugins get most of them as CSS classes in `/sgi.css`, like `sgi-icon-bell-off`. `plugins.json` lists those: the name plugins
use, then the file. Plugins depend on the names, so add to them, but never rename or remove one. The file behind a name can
change.

## Drawing one

- 24x24 grid, solid rounded shapes, and nothing smaller than you can see at 14 pixels
- Two tones: the main shape in full, and accents or what's behind it with `class="back"`, which is shown lighter
- Only `currentColor`, so it works in every theme. Black and white are fine inside a `<mask>`
- `<mask id="cut">` cuts a gap through both tones
- Small tools like arrows and crosses are a single rounded line, and don't move

## Movement

Icons can move a little when the link or button they're in is hovered. In the app that's off unless asked for. HeroUI's `Button`
has it by itself, and the class `sgi-animate` turns it on for one link or button, or for all of them inside something, like the
sidebar. Only use it for real buttons, not for cards, rows, menus, tabs or text links. The website has it everywhere, on its `<body>`.
In plugins every link and button has it, and `sgi-still` turns it off.

The classes are in `icons.css`. One on the `<svg>` moves
the whole icon (`hop` if nothing suits it better), and the others move the part they're on. Don't put one on something
that has a `transform`: put that in a group inside it.
