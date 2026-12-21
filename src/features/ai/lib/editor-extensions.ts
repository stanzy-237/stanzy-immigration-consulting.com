import { Extension, Node, mergeAttributes } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { ListItem } from '@tiptap/extension-list';
import StarterKit from '@tiptap/starter-kit';

import { BLOCK_SEPARATOR, SIGNATURE_WIDTHS, TEXT_ALIGNS, type TextAlign } from '@/features/ai/lib/document-body';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textAlign: { setTextAlign: (align: TextAlign) => ReturnType };
    signature: { insertSignature: (src: string) => ReturnType; updateSignature: (attrs: { width?: number; align?: TextAlign }) => ReturnType };
  }
}

/** `textAlign` on paragraphs and headings: what the PDF and Word exports align by. */
const TextAlignment = Extension.create({
  name: 'textAlign',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => {
              const value = element.style.textAlign;
              return (TEXT_ALIGNS as readonly string[]).includes(value) && value !== 'left' ? value : null;
            },
            renderHTML: (attributes) => (attributes.textAlign && attributes.textAlign !== 'left' ? { style: `text-align: ${attributes.textAlign}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setTextAlign:
        (align) =>
        ({ commands }) =>
          ['paragraph', 'heading'].map((type) => commands.updateAttributes(type, { textAlign: align === 'left' ? null : align })).some(Boolean),
    };
  },
});

/** A signature placed in the document: a PNG the Client drew or typed, dragged where they want it. */
const Signature = Node.create({
  name: 'signature',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { src: { default: null }, width: { default: SIGNATURE_WIDTHS.initial }, align: { default: null } };
  },
  // Never parsed from pasted HTML: a signature only comes from the signature sheet.
  parseHTML() {
    return [];
  },
  renderHTML({ HTMLAttributes, node }) {
    const align = (node.attrs.align as TextAlign | null) ?? 'left';
    return [
      'div',
      { 'data-signature': '', class: 'ai-signature', style: `text-align: ${align}` },
      ['img', mergeAttributes({ src: HTMLAttributes.src, width: HTMLAttributes.width, alt: '', draggable: 'false' })],
    ];
  },
  addCommands() {
    return {
      insertSignature:
        (src) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { src, width: SIGNATURE_WIDTHS.initial, align: null } }),
      updateSignature:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, {
            ...(attrs.width ? { width: Math.min(SIGNATURE_WIDTHS.max, Math.max(SIGNATURE_WIDTHS.min, attrs.width)) } : {}),
            ...(attrs.align ? { align: attrs.align === 'left' ? null : attrs.align } : {}),
          }),
    };
  },
});

/** Only what `documentBodySchema` accepts: headings 1–2, paragraphs, lists, bold, italic, underline, strike. */
export const EDITOR_EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [1, 2] }, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, listItem: false }),
  // One level of list, paragraphs only: what the exports draw.
  ListItem.extend({ content: 'paragraph+' }),
  TextAlignment,
  Signature,
];

/**
 * Where a selection sits in the plain text the server keeps (`plainText`):
 * text blocks in order, joined by a blank line, a line break being « \n ».
 * Null when the selection is empty or spans two blocks (a Retouche rewrites
 * one paragraph at most).
 */
export function selectionRange(doc: PmNode, from: number, to: number): { start: number; end: number; passage: string } | null {
  if (to <= from) return null;
  let offset = 0;
  let found: { start: number; end: number; passage: string } | null = null;
  let first = true;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return true;
    if (!first) offset += BLOCK_SEPARATOR.length;
    first = false;
    const inside = pos + 1;
    const text = node.textBetween(0, node.content.size, '\n', '\n');
    if (from >= inside && to <= inside + node.content.size) {
      const start = offset + node.textBetween(0, from - inside, '\n', '\n').length;
      const passage = node.textBetween(from - inside, to - inside, '\n', '\n');
      if (passage.trim()) found = { start, end: start + passage.length, passage };
    }
    offset += text.length;
    return false;
  });
  return found;
}

/** A Retouche's text as editor content: plain text, line breaks kept, never read as HTML. */
export function textContent(text: string): ({ type: 'text'; text: string } | { type: 'hardBreak' })[] {
  return text
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .split('\n')
    .flatMap((line, i) => [...(i > 0 ? [{ type: 'hardBreak' as const }] : []), ...(line ? [{ type: 'text' as const, text: line }] : [])]);
}
