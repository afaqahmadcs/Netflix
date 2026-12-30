import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTextDirection,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from './aiMarkdown.js';

test('parses inline bold, italic, inline code, and nested bold+code safely', () => {
  assert.deepEqual(parseInlineMarkdown('Watch **Dune** in *IMAX* via `/theaters`.'), [
    { type: 'text', value: 'Watch ' },
    { type: 'bold', children: [{ type: 'text', value: 'Dune' }] },
    { type: 'text', value: ' in ' },
    { type: 'italic', children: [{ type: 'text', value: 'IMAX' }] },
    { type: 'text', value: ' via ' },
    { type: 'code', value: '/theaters' },
    { type: 'text', value: '.' },
  ]);

  assert.deepEqual(parseInlineMarkdown('`**not bold**`'), [
    { type: 'code', value: '**not bold**' },
  ]);

  assert.deepEqual(parseInlineMarkdown('**Price: `PKR 1,500`**'), [
    {
      type: 'bold',
      children: [
        { type: 'text', value: 'Price: ' },
        { type: 'code', value: 'PKR 1,500' },
      ],
    },
  ]);
});

test('keeps malformed and unmatched Markdown markers as harmless plain text', () => {
  assert.deepEqual(parseInlineMarkdown('**unclosed bold'), [
    { type: 'text', value: '**unclosed bold' },
  ]);
  assert.deepEqual(parseInlineMarkdown('*unclosed italic'), [
    { type: 'text', value: '*unclosed italic' },
  ]);
  assert.deepEqual(parseInlineMarkdown('`unclosed code'), [
    { type: 'text', value: '`unclosed code' },
  ]);
  assert.deepEqual(parseInlineMarkdown('2 * 3 * 4'), [
    { type: 'text', value: '2 * 3 * 4' },
  ]);
  assert.deepEqual(parseInlineMarkdown('** ** empty'), [
    { type: 'text', value: '** ** empty' },
  ]);
});

test('treats HTML, scripts, event handlers, and Markdown links strictly as plain text', () => {
  const xss = '<script>alert(1)</script> <img src=x onerror=alert(2)> [click](javascript:alert(3))';
  const tokens = parseInlineMarkdown(xss);
  assert.deepEqual(tokens, [{ type: 'text', value: xss }]);

  const blocks = parseMarkdownBlocks(xss);
  assert.deepEqual(blocks, [{ type: 'paragraph', lines: [xss] }]);
});

test('parses ## and ### headings, paragraphs, and line breaks', () => {
  const input = [
    '## Cinemas in Lahore',
    '### Demo Venue',
    'Line one',
    'Line two',
    '',
    'Second paragraph.',
  ].join('\n');

  assert.deepEqual(parseMarkdownBlocks(input), [
    { type: 'heading', level: 2, text: 'Cinemas in Lahore' },
    { type: 'heading', level: 3, text: 'Demo Venue' },
    { type: 'paragraph', lines: ['Line one', 'Line two'] },
    { type: 'paragraph', lines: ['Second paragraph.'] },
  ]);
});

test('parses unordered lists (- and *), numbered lists, and nested indented sub-bullets', () => {
  const input = [
    '* **Cue Cinema Gulberg (Demo)**',
    '  * **Brand:** Cue Cinema',
    '  - **Formats:** IMAX, 3D',
    '',
    '1. **Stranger Things** (Web Series)',
    '   * **Hall:** Hall 1 — IMAX Theater',
    '   * **Time:** Dec 31, 2026 at 9:30 PM',
    '2. **Breaking Bad** (Web Series)',
  ].join('\n');

  assert.deepEqual(parseMarkdownBlocks(input), [
    {
      type: 'ul',
      items: [
        {
          text: '**Cue Cinema Gulberg (Demo)**',
          subItems: [
            { text: '**Brand:** Cue Cinema' },
            { text: '**Formats:** IMAX, 3D' },
          ],
        },
      ],
    },
    {
      type: 'ol',
      items: [
        {
          text: '**Stranger Things** (Web Series)',
          subItems: [
            { text: '**Hall:** Hall 1 — IMAX Theater' },
            { text: '**Time:** Dec 31, 2026 at 9:30 PM' },
          ],
        },
        { text: '**Breaking Bad** (Web Series)', subItems: [] },
      ],
    },
  ]);
});

test('handles plain text, empty values, null, undefined, and non-strings safely', () => {
  assert.deepEqual(parseMarkdownBlocks(''), []);
  assert.deepEqual(parseMarkdownBlocks('   \n\n  '), []);
  assert.deepEqual(parseMarkdownBlocks(null), []);
  assert.deepEqual(parseMarkdownBlocks(undefined), []);
  assert.deepEqual(parseMarkdownBlocks(123), []);
  assert.deepEqual(parseInlineMarkdown(null), []);
  assert.deepEqual(parseInlineMarkdown(''), []);
  assert.deepEqual(parseMarkdownBlocks('Plain reply text.'), [
    { type: 'paragraph', lines: ['Plain reply text.'] },
  ]);
  // #### and # stay safe paragraph lines (outside ##/### scope)
  assert.deepEqual(parseMarkdownBlocks('# Single hash\n#### Four hashes'), [
    { type: 'paragraph', lines: ['# Single hash', '#### Four hashes'] },
  ]);
});

test('detectTextDirection identifies Urdu and Pashto as rtl and English as ltr', () => {
  assert.equal(detectTextDirection('لاہور میں کون سی فلمیں لگی ہیں؟'), 'rtl');
  assert.equal(detectTextDirection('په لاهور کې دا لاندې سینما شتون لري'), 'rtl');
  assert.equal(detectTextDirection('Here is the cinema available in Lahore.'), 'ltr');
  assert.equal(detectTextDirection('Lahore mein konsi movies lagi hain?'), 'ltr');
  assert.equal(detectTextDirection(''), 'ltr');
  assert.equal(detectTextDirection(null), 'ltr');
  assert.equal(detectTextDirection('12345'), 'ltr');
});

test('detectTextDirection handles mixed-language text, headings, and lists cleanly', () => {
  // Urdu/Pashto lead with English proper nouns stays RTL
  assert.equal(
    detectTextDirection('لاہور میں Cue Cinema Gulberg (Demo) میں فلمیں لگی ہیں۔'),
    'rtl'
  );
  assert.equal(
    detectTextDirection('ځای: Lahore، Pakistan · IMAX, Dolby Atmos'),
    'rtl'
  );
  // English sentence mentioning an Urdu word stays LTR
  assert.equal(
    detectTextDirection('Use the Urdu word فلم to search for movies.'),
    'ltr'
  );

  // Parsed Urdu heading & list blocks stay RTL-detectable
  const md = [
    '## لاہور کے سینما گھر',
    '- **Cue Cinema Gulberg (Demo)** — لاہور میں دستیاب',
    '1. **Stranger Things** — آئی میکس شو ٹائم',
  ].join('\n');
  const blocks = parseMarkdownBlocks(md);
  assert.equal(detectTextDirection(blocks[0].text), 'rtl');
  assert.equal(detectTextDirection(blocks[1].items[0].text), 'ltr');
  assert.equal(detectTextDirection(blocks[2].items[0].text), 'ltr');
});
