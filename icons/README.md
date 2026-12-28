# Icons

SGI's own icons, one SVG each. `pnpm icons` turns them into the components the app (`src/shared/icons`) and the
website (`docs/lib/icons.tsx`) use, so change them here and never there.

- `app/`: used by the app, and available on the website
- `website/`: used by the website and plugins, not by the app
- `brands/`: other companies' logos in their official shape, from [Simple Icons](https://simpleicons.org) (CC0), or the company itself.
  Don't redraw these. `hop` is the only movement they get

`bell-off.svg` becomes `<BellOffIcon />`.

`sgi-still` on an icon, or on anything around it, stops it moving.

## Plugins

Plugins get most of them as CSS classes in `/sgi.css`, like `sgi-icon-bell-off`. `plugins.json` lists those: the name plugins
use, then the file. Plugins depend on the names, so add to them, but never rename or remove one. The file behind a name can
change.

## Drawing one

- 24x24 grid, solid rounded shapes, and nothing smaller than you can see at 14 pixels
- Two tones: the thing itself, and one part behind it with `class="back"`, which is shown lighter
- Only `currentColor`, so it works in every theme. Black and white are fine inside a `<mask>`
- `<mask id="cut">` cuts a gap through both tones
- Small tools like arrows and crosses are a single rounded line, and don't move

## Movement

Icons move a little when the link or button they're in is hovered. The classes are in `icons.css`. One on the `<svg>` moves
the whole icon (`hop` if nothing suits it better), and the others move the part they're on. Don't put one on something
that has a `transform`: put that in a group inside it.
