// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { parseIntro, parseMarkdown } from '../markdown'

describe('parseMarkdown', () => {
  it('reads what release notes are made of', () => {
    const blocks = parseMarkdown(
      '## Fixed\n\nTwo lines\nin one paragraph.\n\n- **bold** and `code`\n- a long item\n  that goes on\n\n1. first\n\n```\nnpm run build\n```\n',
    )
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'paragraph', 'list', 'list', 'code'])
    expect(blocks[1]).toEqual({ type: 'paragraph', content: [{ type: 'text', text: 'Two lines in one paragraph.' }] })
    expect(blocks[2]).toEqual({
      type: 'list',
      ordered: false,
      items: [
        [{ type: 'bold', text: 'bold' }, { type: 'text', text: ' and ' }, { type: 'code', text: 'code' }],
        [{ type: 'text', text: 'a long item that goes on' }],
      ],
    })
    expect(blocks[4]).toEqual({ type: 'code', text: 'npm run build' })
  })

  it('links only to web addresses', () => {
    const [block] = parseMarkdown('[good](https://example.com) [bad](javascript:alert(1)) see https://example.com/a.')
    const parts = block.type === 'paragraph' ? block.content : []
    expect(parts.filter((part) => part.type === 'link')).toEqual([
      { type: 'link', text: 'good', href: 'https://example.com' },
      { type: 'link', text: 'https://example.com/a', href: 'https://example.com/a' },
    ])
  })

  it('takes the gist of the notes', () => {
    const text = (source: string) => parseIntro(source).map((block) => block.type)
    expect(text('Gist.\n\n## Fixes\n\n- one')).toEqual(['paragraph'])
    expect(text('## Fixes\n\n- one\n\n## Upgrading\n\nPull.')).toEqual(['heading', 'list'])
    expect(text('Only this.')).toEqual(['paragraph'])
    expect(text('')).toEqual([])
  })

  it('leaves markup as text', () => {
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }] },
    ])
  })
})
