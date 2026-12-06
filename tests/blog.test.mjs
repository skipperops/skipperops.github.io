import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertUniqueSlugs, escapeHtml, formatDate, isValidDate, parsePost,
  renderPostList, replaceWritingsRegion, sortPostsNewestFirst,
} from '../scripts/lib/posts.mjs';

test('accepts real calendar dates and rejects impossible dates', () => {
  assert.equal(isValidDate('2024-02-29'), true);
  assert.equal(isValidDate('2026-02-29'), false);
  assert.equal(isValidDate('2026-13-01'), false);
  assert.equal(isValidDate('2026-2-01'), false);
});

test('parses simple date-prefixed Markdown without front matter', () => {
  const post = parsePost('# Linux Text Processing\n\nArticle body.', '2026-12-06-linux-text-processing.md');
  assert.equal(post.title, 'Linux Text Processing');
  assert.equal(post.slug, 'linux-text-processing');
  assert.equal(post.pubDate, '2026-12-06');
  assert.equal(post.content, 'Article body.');
});

test('requires an H1 at the beginning of a simple post', () => {
  assert.throws(() => parsePost('## Not H1\n\nBody', '2026-12-06-invalid.md'), /H1 article title/);
});

test('rejects invalid date-prefixed filenames', () => {
  assert.throws(() => parsePost('# Title', '2026-02-30-invalid-date.md'), /invalid calendar date/);
  assert.throws(() => parsePost('# Title', '2026-12-6-bad-date.md'), /expected YYYY-MM-DD-slug/);
});

test('parses and preserves the legacy AWS front matter format', () => {
  const source = '---\ntitle: Original AWS Article\ndescription: Description\npubDate: 2026-10-08\nupdatedDate: 2026-10-08\ntags:\n  - AWS\n---\n\n> Disclaimer\n\n## Background\n\nBody';
  const post = parsePost(source, 'aws-saa-experience.md');
  assert.equal(post.title, 'Original AWS Article');
  assert.equal(post.pubDate, '2026-10-08');
  assert.match(post.content, /^> Disclaimer/);
});

test('rejects missing legacy front matter and required fields', () => {
  assert.throws(() => parsePost('# Title', 'legacy-post.md'), /front matter/);
  assert.throws(() => parsePost('---\npubDate: 2026-10-08\n---\nBody', 'no-title.md'), /missing title/);
  assert.throws(() => parsePost('---\ntitle: Missing Date\n---\nBody', 'no-date.md'), /invalid pubDate/);
});

test('rejects invalid or ambiguous slugs', () => {
  assert.throws(() => parsePost('---\ntitle: T\npubDate: 2026-01-01\n---\nBody', 'Bad_slug.md'), /lowercase kebab-case/);
  assert.throws(() => parsePost('# Title', '2026-12-06-bad--slug.md'), /expected YYYY-MM-DD-slug/);
});

test('sorts articles newest first and uses slug as a same-day tie breaker', () => {
  const posts = [
    { slug: 'z-post', pubDate: '2026-12-06' },
    { slug: 'older', pubDate: '2026-11-30' },
    { slug: 'a-post', pubDate: '2026-12-06' },
  ];
  assert.deepEqual(sortPostsNewestFirst(posts).map((post) => post.slug), ['a-post', 'z-post', 'older']);
});

test('rejects duplicate slugs', () => {
  const post = { slug: 'same', pubDate: '2026-12-06' };
  assert.throws(() => assertUniqueSlugs([post, post]), /Duplicate article slug/);
});

test('formats article dates in English', () => {
  assert.equal(formatDate('2026-10-08'), 'Oct 8, 2026');
});

test('escapes metadata before placing it in HTML', () => {
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
});

test('renders date-left title-right Writings links', () => {
  const html = renderPostList([{ slug: 'aws', title: 'AWS SAA', pubDate: '2026-10-08' }]);
  assert.match(html, /<time datetime="2026-10-08">Oct 8, 2026<\/time>/);
  assert.match(html, /href="\/blog\/aws\/">AWS SAA<\/a>/);
});

test('replaces only the marked Writings region', () => {
  const source = '<ul><!-- WRITINGS:START --><!-- WRITINGS:END --></ul><p>Keep</p>';
  const result = replaceWritingsRegion(source, '<li>Article</li>');
  assert.match(result, /<li>Article<\/li>/);
  assert.match(result, /<p>Keep<\/p>/);
  assert.throws(() => replaceWritingsRegion('<p>No markers</p>', ''), /exactly one/);
});

test('Markdown renderer escapes raw HTML', async () => {
  const { default: MarkdownIt } = await import('markdown-it');
  const parser = new MarkdownIt({ html: false });
  const rendered = parser.render('<script>alert(1)</script>');
  assert.doesNotMatch(rendered, /<script>/i);
  assert.match(rendered, /&lt;script&gt;/i);
});
