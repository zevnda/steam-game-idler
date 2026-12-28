// Decides whether a PR can skip the checks on a Mac, see checks.yml. GitHub's Macs are slow to get, and most Rust
// changes compile the same on Linux, which is always checked. Everything is still checked on a Mac after merging.
//
//   node scripts/needs-mac-checks.mjs <base commit>
//
// Prints `rust` (whether the change could break only a Mac) and `lib` (whether it does more to lib.rs than list
// modules and commands). When in doubt it's true, and checks.yml takes a missing answer as true as well.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const LIB = 'src-tauri/src/lib.rs'
const OURSELVES = ['.github/workflows/checks.yml', 'scripts/needs-mac-checks.mjs']

// Code that isn't the same on every system. Linux too: something that's only there on Linux passes the Linux check.
const PER_SYSTEM =
  /macos|linux|unix|apple|target_vendor|target_arch|not\(\s*(windows|target_|any\b|all\b)/

// `mod name;` and `feature::commands::name,`, which nearly every feature adds to lib.rs
const LISTED = /^\s*(?:(?:pub(?:\(crate\))? )?mod \w+;|\w+(?:::\w+)+,)?\s*$/

// `files` is [path, content before, content after] for each changed file, and `libLines` what was added to or removed
// from lib.rs.
export const decide = (files, libLines) => {
  if (files.some(([path]) => OURSELVES.includes(path))) return { rust: true, lib: true }
  const lib = libLines.some(line => !LISTED.test(line))
  const rust = files.some(([path, before, after]) => {
    if (!path.startsWith('src-tauri/')) return false
    if (path === LIB) return lib
    if (path.endsWith('.rs')) return [path, before, after].some(text => PER_SYSTEM.test(text))
    // Packages, the app's settings and so on. Scripts and styles are only text to the compiler.
    return !/\.(js|css|html)$/.test(path)
  })
  return { rust, lib }
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 })

const main = (base, head = 'HEAD') => {
  const files = git('diff', '--no-renames', '--name-status', '-z', base, head)
    .split('\0')
    .slice(0, -1)
    .reduce((pairs, part, i) => (i % 2 ? pairs.at(-1).push(part) : pairs.push([part]), pairs), [])
    .map(([status, path]) => {
      const isRust = path.startsWith('src-tauri/') && path.endsWith('.rs')
      const at = commit => (isRust ? git('show', `${commit}:${path}`) : '')
      return [path, status === 'A' ? '' : at(base), status === 'D' ? '' : at(head)]
    })
  const libLines = git('diff', '--no-renames', '-U0', base, head, '--', LIB)
    .split('\n')
    .filter(line => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line))
    .map(line => line.slice(1))
  const { rust, lib } = decide(files, libLines)
  process.stdout.write(`rust=${rust}\nlib=${lib}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main(...process.argv.slice(2))
