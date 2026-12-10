import MarkdownIt from 'markdown-it'

// html: false: raw HTML in the Markdown is shown as text, never run. The content comes
// from the admin, but a compromised admin account must not be able to inject scripts.
const md = new MarkdownIt({ html: false, linkify: true, breaks: true })

// External links open in a new tab.
const defaultLinkOpen = md.renderer.rules.link_open
  ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx]!
  if (/^https?:\/\//.test(token.attrGet('href') ?? '')) {
    token.attrSet('target', '_blank')
    token.attrSet('rel', 'noopener noreferrer')
  }
  return defaultLinkOpen(tokens, idx, options, env, self)
}

export function renderMarkdown(source: string) {
  return md.render(source)
}
