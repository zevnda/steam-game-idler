/** Compares the Permissions page, which is written by hand, with the permissions the app has. */

const LEVELS = { Normal: '⚪', Risky: '🟠', Dangerous: '🔴' }

/** The part of `text` between two pieces of code, so a change there fails loudly instead of passing. */
function between(text, start, end) {
  const from = text.indexOf(start)
  const to = text.indexOf(end, from)
  if (from === -1 || to === -1) throw new Error(`permissions.rs no longer has "${start}"`)
  return text.slice(from, to)
}

/**
 * `rust` is permissions.rs, `page` is permissions.mdx and `normal` are the services that are harmless to
 * read. Returns what isn't as it should be, as text.
 */
export function permissionProblems(rust, page, normal) {
  const problems = []
  const parsing = between(rust, 'impl FromStr for Permission', 'impl Serialize for Permission')
  const names = [...parsing.matchAll(/^\s*"([a-z-]+)" => Self::(\w+)/gm)]
  if (names.length === 0) throw new Error('no permissions found in permissions.rs')

  const rating = between(rust, 'pub fn risk(', '/// Whether holding')
  const levelOf = variant => {
    // Each arm is `Self::One | Self::Two => RiskLevel::X`. One with a condition is about services.
    for (const [, arm, level] of rating.matchAll(
      /((?:\s*\|?\s*Self::\w+(?:\([^)]*\))?)+)\s*=>\s*RiskLevel::(\w+)/g,
    ))
      if (new RegExp(`Self::${variant}\\b`).test(arm)) return LEVELS[level]
    return LEVELS.Normal
  }

  const rows = new Map(
    [...page.matchAll(/^\| `([^`]+)` \|.*\| ([^|]+) \|\r?$/gm)].map(([, name, level]) => [
      name,
      level.trim(),
    ]),
  )
  for (const [, name, variant] of names) {
    const level = levelOf(variant)
    if (!rows.has(name)) problems.push(`"${name}" isn't on the Permissions page`)
    else if (rows.get(name) !== level)
      problems.push(
        `"${name}" is ${level} in the app, but ${rows.get(name)} on the Permissions page`,
      )
  }
  // The rest are patterns, such as `net:api.example.com`.
  for (const name of rows.keys())
    if (!name.includes(':') && !names.some(([, known]) => known === name))
      problems.push(`"${name}" is on the Permissions page, but the app doesn't have it`)

  const listed =
    page.match(/These are the read-only ones: (.*)/)?.[1].match(/(?<=`)\w+(?=`)/g) ?? []
  for (const service of normal)
    if (!listed.includes(service))
      problems.push(`${service} isn't in the Permissions page's list of read-only services`)
  for (const service of listed)
    if (!normal.includes(service))
      problems.push(
        `${service} is in the Permissions page's list of read-only services, but isn't one`,
      )
  return problems
}
