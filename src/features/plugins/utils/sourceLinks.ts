const GITHUB_REPO = /^https:\/\/github\.com\/[^/]+\/[^/]+/

// Where a plugin's code is and where its problems are reported, from the link to its source. Every
// approved plugin is on GitHub with its issues turned on (the plugins repository checks that). One
// being developed can point anywhere.
export function sourceLinks(source: string | null) {
  const repo = source?.match(GITHUB_REPO)?.[0]
  return { source, isGitHub: Boolean(repo), issues: repo ? `${repo}/issues` : null }
}
