// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

// Just enough Markdown for release notes: headings, paragraphs, lists, code,
// bold and links. It returns data, not HTML, so nothing in the notes can end
// up as markup on the page.

export type Inline =
  | { type: 'text' | 'code'; text: string }
  | { type: 'bold'; content: Inline[] }
  | { type: 'link'; text: string; href: string }

export type Item = { content: Inline[]; children: Inline[][] }

export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'list'; ordered: boolean; items: Item[] }
  | { type: 'code'; text: string }

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>)]*[^\s<>).,;:])/g

const parseInline = (source: string): Inline[] => {
  const parts: Inline[] = []
  let last = 0
  for (const match of source.matchAll(INLINE)) {
    if (match.index > last) parts.push({ type: 'text', text: source.slice(last, match.index) })
    const [whole, code, bold, label, href, bare] = match
    if (code) parts.push({ type: 'code', text: code })
    else if (bold) parts.push({ type: 'bold', content: parseInline(bold) })
    else if (bare) parts.push({ type: 'link', text: bare, href: bare })
    else if (/^https?:\/\//i.test(href)) parts.push({ type: 'link', text: label, href })
    else parts.push({ type: 'text', text: label })
    last = match.index + whole.length
  }
  if (last < source.length) parts.push({ type: 'text', text: source.slice(last) })
  return parts
}

type OpenList = { ordered: boolean; items: { text: string; children: string[] }[] }

export const parseMarkdown = (source: string): Block[] => {
  const blocks: Block[] = []
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  let paragraph: string[] = []
  let list = null as OpenList | null

  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) })
    if (list) {
      const items = list.items.map((item) => ({ content: parseInline(item.text), children: item.children.map(parseInline) }))
      blocks.push({ type: 'list', ordered: list.ordered, items })
    }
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
    const above = list?.items.at(-1)
    if (!line.trim()) {
      flush()
    } else if (heading) {
      flush()
      blocks.push({ type: 'heading', content: parseInline(heading[1]) })
    } else if (item && above && /^\s{2,}/.test(line)) {
      above.children.push(item[2])
    } else if (item) {
      const ordered = item[1] !== undefined
      if (list?.ordered !== ordered) {
        flush()
        list = { ordered, items: [] }
      }
      list.items.push({ text: item[2], children: [] })
    } else if (above) {
      // A long item continues on the next line.
      if (above.children.length) above.children[above.children.length - 1] += ` ${line.trim()}`
      else above.text += ` ${line.trim()}`
    } else {
      paragraph.push(line.trim())
    }
  }
  flush()
  return blocks
}
