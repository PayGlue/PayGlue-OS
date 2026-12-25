// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

// Just enough Markdown for release notes: headings, paragraphs, lists, code,
// bold and links. It returns data, not HTML, so nothing in the notes can end
// up as markup on the page.

export type Inline =
  | { type: 'text' | 'bold' | 'code'; text: string }
  | { type: 'link'; text: string; href: string }

export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'code'; text: string }

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>)]*[^\s<>).,;:])/g

const parseInline = (source: string): Inline[] => {
  const parts: Inline[] = []
  let last = 0
  for (const match of source.matchAll(INLINE)) {
    if (match.index > last) parts.push({ type: 'text', text: source.slice(last, match.index) })
    const [whole, code, bold, label, href, bare] = match
    if (code) parts.push({ type: 'code', text: code })
    else if (bold) parts.push({ type: 'bold', text: bold })
    else if (bare) parts.push({ type: 'link', text: bare, href: bare })
    else if (/^https?:\/\//i.test(href)) parts.push({ type: 'link', text: label, href })
    else parts.push({ type: 'text', text: label })
    last = match.index + whole.length
  }
  if (last < source.length) parts.push({ type: 'text', text: source.slice(last) })
  return parts
}

export const parseMarkdown = (source: string): Block[] => {
  const blocks: Block[] = []
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) })
    if (list) blocks.push({ type: 'list', ordered: list.ordered, items: list.items.map(parseInline) })
    paragraph = []
    list = null
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i])
      blocks.push({ type: 'code', text: code.join('\n') })
      continue
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const item = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(line)
    if (!line.trim()) {
      flush()
    } else if (heading) {
      flush()
      blocks.push({ type: 'heading', content: parseInline(heading[1]) })
    } else if (item) {
      const ordered = item[1] !== undefined
      if (!list || (list as { ordered: boolean }).ordered !== ordered) {
        flush()
        list = { ordered, items: [] }
      }
      list!.items.push(item[2])
    } else if (list) {
      // A long item continues on the next line.
      const items: string[] = (list as { items: string[] }).items
      items[items.length - 1] += ` ${line.trim()}`
    } else {
      paragraph.push(line.trim())
    }
  }
  flush()
  return blocks
}

/** What notes say before their first section, or that section if they start with one. */
export const parseIntro = (source: string): Block[] => {
  const blocks = parseMarkdown(source)
  const headings = blocks.flatMap((block, i) => (block.type === 'heading' ? [i] : []))
  const end = headings[0] === 0 ? headings[1] : headings[0]
  return blocks.slice(0, end)
}
