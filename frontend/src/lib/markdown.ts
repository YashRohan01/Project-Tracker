function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const MENTION_CLASS = 'inline-block rounded px-1 font-medium text-brand bg-brand/10'

/** Mentions are stored in comment text as `@[Name](user:<id>)`. */
export function mentionToken(name: string, userId: string) {
  return `@[${name.replace(/[[\]]/g, '')}](user:${userId})`
}

function renderInline(line: string): string {
  let html = line
  html = html.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-canvas-sunken font-mono text-[0.85em]">$1</code>')
  html = html.replace(
    /@\[([^\]]+)\]\(user:([A-Za-z0-9_-]+)\)/g,
    `<span data-mention-id="$2" contenteditable="false" class="${MENTION_CLASS}">@$1</span>`,
  )
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-brand underline">$1</a>',
  )
  return html
}

const BULLET_LINE = /^-\s+(.*)/
const NUMBERED_LINE = /^\d+\.\s+(.*)/

/**
 * Minimal, safe markdown-ish renderer: escapes HTML first, then applies a
 * small whitelist of inline patterns (bold, italic, code, links) plus bullet
 * and numbered lists. No raw HTML from the source string can survive the
 * initial escape step.
 */
export function renderLightMarkdown(input: string): string {
  const lines = escapeHtml(input).split('\n')
  const blocks: { html: string; list: boolean }[] = []
  let i = 0
  while (i < lines.length) {
    const bulletMatch = BULLET_LINE.exec(lines[i])
    const numberedMatch = !bulletMatch && NUMBERED_LINE.exec(lines[i])
    if (bulletMatch || numberedMatch) {
      const pattern = bulletMatch ? BULLET_LINE : NUMBERED_LINE
      const items: string[] = []
      while (i < lines.length) {
        const m = pattern.exec(lines[i])
        if (!m) break
        items.push(`<li>${renderInline(m[1])}</li>`)
        i++
      }
      const tag = bulletMatch ? 'ul' : 'ol'
      const listClass = bulletMatch ? 'list-disc' : 'list-decimal'
      blocks.push({ html: `<${tag} class="${listClass} pl-5 my-1">${items.join('')}</${tag}>`, list: true })
      continue
    }
    blocks.push({ html: renderInline(lines[i]), list: false })
    i++
  }
  // A list is already its own block, so no <br/> around it (that would add a
  // phantom blank line before and after every list).
  return blocks.map((b, idx) => (idx > 0 && !b.list && !blocks[idx - 1].list ? `<br/>${b.html}` : b.html)).join('')
}
