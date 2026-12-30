/**
 * Minimal, safe Markdown tokenizer for untrusted NETFLIX AI assistant replies.
 *
 * Security invariants:
 * - Pure string scanning — zero HTML parsing, zero regex backtracking, zero eval.
 * - Never creates <a>/<img>/<script> nodes; Markdown links & raw HTML stay plain text.
 * - Designed to be rendered strictly through React elements (automatic text escaping).
 */

const MAX_MARKDOWN_CHARS = 20_000;
const MAX_INLINE_DEPTH = 2;

const HEADING_RE = /^(#{2,3})\s+(.+?)\s*$/;
const UNORDERED_ITEM_RE = /^(\s*)[-*]\s+(.+)$/;
const ORDERED_ITEM_RE = /^(\s*)\d+\.\s+(.+)$/;
const RTL_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR_CHAR_RE = /[A-Za-z]/;

/**
 * Determine natural reading direction (`'rtl'` | `'ltr'`) for a text block.
 * - Counts strong RTL (Urdu/Pashto/Arabic script) vs Latin characters so mixed
 *   Urdu/Pashto replies with English movie/cinema titles still align cleanly RTL.
 * - Pure English, empty, or non-string inputs default to `'ltr'`.
 */
export function detectTextDirection(input) {
  if (typeof input !== 'string' || !input) return 'ltr';
  let rtlCount = 0;
  let ltrCount = 0;
  let firstStrong = null;

  for (const ch of input) {
    if (RTL_CHAR_RE.test(ch)) {
      rtlCount += 1;
      if (firstStrong === null) firstStrong = 'rtl';
    } else if (LTR_CHAR_RE.test(ch)) {
      ltrCount += 1;
      if (firstStrong === null) firstStrong = 'ltr';
    }
  }

  if (rtlCount === 0) return 'ltr';
  if (ltrCount === 0) return 'rtl';
  if (firstStrong === 'rtl') return 'rtl';
  return rtlCount > ltrCount ? 'rtl' : 'ltr';
}

function pushText(tokens, text) {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === 'text') {
    last.value += text;
  } else {
    tokens.push({ type: 'text', value: text });
  }
}

function findSingleStarClose(src, startIdx) {
  for (let i = startIdx; i < src.length; i += 1) {
    if (src[i] !== '*') continue;
    // Skip double-star runs inside italic scan
    if (src[i + 1] === '*') {
      i += 1;
      continue;
    }
    if (src[i - 1] === ' ') continue;
    return i;
  }
  return -1;
}

/**
 * Parse inline Markdown (`code`, **bold**, *italic*) safely into tokens.
 * Unmatched markers, raw HTML, and Markdown links remain plain text tokens.
 */
export function parseInlineMarkdown(input, depth = 0) {
  if (typeof input !== 'string' || !input) return [];
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Inline code: `...` (no nested inline formatting inside code)
    if (ch === '`') {
      const close = input.indexOf('`', i + 1);
      if (close > i + 1) {
        const inner = input.slice(i + 1, close);
        tokens.push({ type: 'code', value: inner });
        i = close + 1;
        continue;
      }
      pushText(tokens, '`');
      i += 1;
      continue;
    }

    // Bold: **...**
    if (depth < MAX_INLINE_DEPTH && ch === '*' && input[i + 1] === '*') {
      const close = input.indexOf('**', i + 2);
      if (close > i + 2) {
        const inner = input.slice(i + 2, close);
        if (inner.trim().length > 0 && !inner.startsWith(' ') && !inner.endsWith(' ')) {
          tokens.push({
            type: 'bold',
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = close + 2;
          continue;
        }
      }
      pushText(tokens, '**');
      i += 2;
      continue;
    }

    // Italic: *...* (must not start with whitespace or double star)
    if (
      depth < MAX_INLINE_DEPTH &&
      ch === '*' &&
      input[i + 1] !== '*' &&
      input[i + 1] !== undefined &&
      input[i + 1] !== ' '
    ) {
      const close = findSingleStarClose(input, i + 1);
      if (close > i + 1) {
        const inner = input.slice(i + 1, close);
        if (inner.trim().length > 0) {
          tokens.push({
            type: 'italic',
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = close + 1;
          continue;
        }
      }
      pushText(tokens, '*');
      i += 1;
      continue;
    }

    pushText(tokens, ch);
    i += 1;
  }

  return tokens;
}

/**
 * Parse block-level Markdown (##/### headings, unordered/ordered lists with optional
 * indented sub-bullets, and paragraphs preserving single line breaks).
 */
export function parseMarkdownBlocks(input) {
  if (typeof input !== 'string') return [];
  const normalized = input
    .slice(0, MAX_MARKDOWN_CHARS)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  if (!normalized.trim()) return [];

  const lines = normalized.split('\n');
  const blocks = [];
  let paragraphLines = [];
  let activeList = null;

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (activeList) {
      blocks.push(activeList);
      activeList = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      continue;
    }

    const olMatch = rawLine.match(ORDERED_ITEM_RE);
    if (olMatch && olMatch[1].length < 2) {
      flushParagraph();
      if (!activeList || activeList.type !== 'ol') {
        flushList();
        activeList = { type: 'ol', items: [] };
      }
      activeList.items.push({ text: olMatch[2].trim(), subItems: [] });
      continue;
    }

    const ulMatch = rawLine.match(UNORDERED_ITEM_RE);
    if (ulMatch) {
      const indent = ulMatch[1].length;
      const itemText = ulMatch[2].trim();
      flushParagraph();

      // Attach indented sub-bullets to the previous list item (common Gemini output)
      if (indent >= 2 && activeList && activeList.items.length > 0) {
        activeList.items[activeList.items.length - 1].subItems.push({
          text: itemText,
        });
        continue;
      }

      if (!activeList || activeList.type !== 'ul') {
        flushList();
        activeList = { type: 'ul', items: [] };
      }
      activeList.items.push({ text: itemText, subItems: [] });
      continue;
    }

    flushList();
    paragraphLines.push(rawLine.trimEnd());
  }

  flushParagraph();
  flushList();

  return blocks;
}
