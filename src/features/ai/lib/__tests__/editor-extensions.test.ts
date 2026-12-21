// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';

import { documentBodySchema, DEFAULT_SETTINGS, plainText } from '@/features/ai/lib/document-body';
import { EDITOR_EXTENSIONS, selectionRange, textContent } from '@/features/ai/lib/editor-extensions';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
let editor: Editor | null = null;
afterEach(() => editor?.destroy());

const make = (content: unknown) => (editor = new Editor({ extensions: EDITOR_EXTENSIONS, content: content as object }));

describe('the editor', () => {
  it('writes only what the document schema accepts, whatever is pasted', () => {
    const e = make(
      '<h1 style="text-align:center">Objet</h1><p><b>Madame</b><br><i>Monsieur</i> <u>x</u> <s>y</s></p><ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul><img src="https://evil.example/x.png"><a href="javascript:alert(1)">lien</a><blockquote>q</blockquote><pre>code</pre>',
    );
    e.commands.insertSignature(PNG);
    const body = { version: 1, settings: DEFAULT_SETTINGS, doc: e.getJSON() };
    const parsed = documentBodySchema.safeParse(body);
    expect(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 2))).toBe(true);
  });

  it('points a selection at the same place in the plain text the server keeps', () => {
    const e = make('<p>Bonjour.</p><ul><li><p>Une tâche</p></li></ul><p>Je suis<br>développeuse depuis cinq ans.</p>');
    const text = plainText(documentBodySchema.parse({ version: 1, settings: DEFAULT_SETTINGS, doc: e.getJSON() }).doc);
    let from = 0;
    let to = 0;
    e.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'développeuse depuis cinq ans.') {
        from = pos;
        to = pos + node.nodeSize;
      }
    });
    const range = selectionRange(e.state.doc, from - 8, to)!; // « Je suis » + the line break
    expect(range.passage).toBe('Je suis\ndéveloppeuse depuis cinq ans.');
    expect(text.slice(range.start, range.end)).toBe(range.passage);
  });

  it('refuses a selection across two paragraphs', () => {
    const e = make('<p>Un</p><p>Deux</p>');
    expect(selectionRange(e.state.doc, 1, e.state.doc.content.size - 1)).toBeNull();
  });

  it('turns a Retouche into text, never into markup', () => {
    expect(textContent('Ligne <img src=x onerror=alert(1)>\n\nDeux')).toEqual([
      { type: 'text', text: 'Ligne <img src=x onerror=alert(1)>' },
      { type: 'hardBreak' },
      { type: 'text', text: 'Deux' },
    ]);
  });
});
