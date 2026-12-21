import { describe, expect, it } from 'vitest';

import { bodyFromText, DEFAULT_SETTINGS, documentBodySchema, plainText, readBody } from '@/features/ai/lib/document-body';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const body = (content: unknown[]) => ({ version: 1, settings: DEFAULT_SETTINGS, doc: { type: 'doc', content } });

describe('documentBodySchema', () => {
  it('takes what the editor writes: headings, aligned paragraphs, marks, lists, a signature', () => {
    const doc = body([
      { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: 'Objet' }] },
      {
        type: 'paragraph',
        attrs: { textAlign: null },
        content: [{ type: 'text', text: 'Madame,', marks: [{ type: 'bold' }] }, { type: 'hardBreak' }, { type: 'text', text: 'Monsieur' }],
      },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Une tâche' }] }] }] },
      { type: 'orderedList', attrs: { start: 1, type: null }, content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
      { type: 'signature', attrs: { src: PNG, width: 180, align: 'left' } },
    ]);
    expect(documentBodySchema.safeParse(doc).success).toBe(true);
  });

  it.each([
    ['an unknown node', [{ type: 'image', attrs: { src: 'https://evil.example/x.png' } }]],
    ['an unknown mark', [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }]],
    ['an extra attribute', [{ type: 'paragraph', attrs: { textAlign: 'left', style: 'color:red' } }]],
    ['a nested list', [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'bulletList', content: [] }] }] }]],
    ['a signature that is not a PNG', [{ type: 'signature', attrs: { src: 'data:image/svg+xml;base64,PHN2Zz4=', width: 180 } }]],
    ['a PNG data URL with other bytes', [{ type: 'signature', attrs: { src: 'data:image/png;base64,PHN2Zz4=', width: 180 } }]],
    ['three signatures', [1, 2, 3].map(() => ({ type: 'signature', attrs: { src: PNG, width: 180 } }))],
  ])('refuses %s', (_name, content) => {
    expect(documentBodySchema.safeParse(body(content)).success).toBe(false);
  });

  it('refuses a document past the length limit', () => {
    const long = 'a'.repeat(41_000);
    expect(documentBodySchema.safeParse(body([{ type: 'paragraph', content: [{ type: 'text', text: long }] }])).success).toBe(false);
  });
});

describe('plainText', () => {
  it('joins text blocks with a blank line, list items included, signatures left out', () => {
    const doc = body([
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Objet' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Ligne' }, { type: 'hardBreak' }, { type: 'text', text: 'deux' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tâche' }] }] }] },
      { type: 'signature', attrs: { src: PNG, width: 180 } },
    ]);
    expect(plainText(documentBodySchema.parse(doc).doc)).toBe('Objet\n\nLigne\ndeux\n\nTâche');
  });

  it('round-trips a plain-text document', () => {
    const text = 'Bonjour.\n\nJe suis développeuse\ndepuis cinq ans.';
    expect(plainText(bodyFromText(text).doc)).toBe(text);
  });

  it('reads a missing or broken body as the plain text', () => {
    expect(plainText(readBody(null, 'A\n\nB').doc)).toBe('A\n\nB');
    expect(plainText(readBody({ version: 2 }, 'A').doc)).toBe('A');
  });
});
