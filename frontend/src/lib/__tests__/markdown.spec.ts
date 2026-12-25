// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { parseMarkdown } from '../markdown'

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
        {
          content: [
            { type: 'bold', content: [{ type: 'text', text: 'bold' }] },
            { type: 'text', text: ' and ' },
            { type: 'code', text: 'code' },
          ],
          children: [],
        },
        { content: [{ type: 'text', text: 'a long item that goes on' }], children: [] },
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

  it('keeps the items below an item, and code inside bold text', () => {
    expect(parseMarkdown('- **`a_command`** runs\n  - first\n    goes on\n  - second\n- next')).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [
          {
            content: [
              { type: 'bold', content: [{ type: 'code', text: 'a_command' }] },
              { type: 'text', text: ' runs' },
            ],
            children: [[{ type: 'text', text: 'first goes on' }], [{ type: 'text', text: 'second' }]],
          },
          { content: [{ type: 'text', text: 'next' }], children: [] },
        ],
      },
    ])
  })

  it('leaves markup as text', () => {
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }] },
    ])
  })
})
