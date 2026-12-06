import path from 'node:path';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATED_FILE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function formatDate(value) {
  if (!isValidDate(value)) throw new Error('Invalid date: ' + value);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(value + 'T00:00:00Z'));
}

function parseLegacyFrontMatter(source, fileName) {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(fileName + ': expected legacy YAML front matter.');
  const data = {};
  let listKey = null;
  for (const [index, line] of match[1].split('\n').entries()) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item) {
      if (!listKey || !Array.isArray(data[listKey])) throw new Error(fileName + ': unexpected YAML list item at line ' + (index + 1));
      data[listKey].push(item[1].trim());
      continue;
    }
    const colon = line.indexOf(':');
    if (colon < 1) throw new Error(fileName + ': invalid front matter at line ' + (index + 1));
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (Object.hasOwn(data, key)) throw new Error(fileName + ': duplicate field ' + key);
    if (value === '') {
      data[key] = [];
      listKey = key;
    } else {
      data[key] = value;
      listKey = null;
    }
  }
  return { data, body: match[2].trimStart() };
}

function removeMatchingH1(body, title) {
  const lines = body.split('\n');
  const index = lines.findIndex((line) => line.trim() !== '');
  if (index >= 0) {
    const heading = lines[index].match(/^#\s+(.+?)\s*#*\s*$/);
    if (heading && heading[1].trim() === title.trim()) {
      lines.splice(index, 1);
      while (lines[index] === '') lines.splice(index, 1);
    }
  }
  return lines.join('\n').trim();
}

export function parsePost(source, filePath) {
  const name = path.basename(filePath);
  if (!name.endsWith('.md')) throw new Error(name + ': article must use .md extension.');
  const dated = name.match(DATED_FILE);
  if (dated) {
    const date = dated[1];
    const slug = dated[2];
    if (!isValidDate(date)) throw new Error(name + ': invalid calendar date in filename.');
    const lines = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trimStart().split('\n');
    const first = lines.findIndex((line) => line.trim() !== '');
    const heading = first >= 0 ? lines[first].match(/^#\s+(.+?)\s*#*\s*$/) : null;
    if (!heading || !heading[1].trim()) throw new Error(name + ': first non-empty line must be an H1 article title.');
    lines.splice(first, 1);
    while (lines[first] === '') lines.splice(first, 1);
    return { slug, title: heading[1].trim(), description: '', pubDate: date, updatedDate: null, content: lines.join('\n').trim(), sourcePath: filePath };
  }
  if (/^\d{4}-\d{1,2}-\d{1,2}-/.test(name)) throw new Error(name + ': expected YYYY-MM-DD-slug.md with a valid date.');
  const slug = name.slice(0, -3);
  if (!SLUG.test(slug)) throw new Error(name + ': use a lowercase kebab-case filename.');
  const parsed = parseLegacyFrontMatter(source, name);
  const title = parsed.data.title;
  if (typeof title !== 'string' || !title.trim()) throw new Error(name + ': missing title.');
  if (!isValidDate(parsed.data.pubDate)) throw new Error(name + ': invalid pubDate.');
  if (parsed.data.updatedDate && !isValidDate(parsed.data.updatedDate)) throw new Error(name + ': invalid updatedDate.');
  return {
    slug, title: title.trim(),
    description: typeof parsed.data.description === 'string' ? parsed.data.description.trim() : '',
    pubDate: parsed.data.pubDate, updatedDate: parsed.data.updatedDate || null,
    content: removeMatchingH1(parsed.body, title), sourcePath: filePath,
  };
}

export function sortPostsNewestFirst(posts) {
  return [...posts].sort((a, b) => b.pubDate.localeCompare(a.pubDate) || a.slug.localeCompare(b.slug));
}

export function assertUniqueSlugs(posts) {
  const seen = new Set();
  for (const post of posts) {
    if (seen.has(post.slug)) throw new Error('Duplicate article slug: ' + post.slug);
    seen.add(post.slug);
  }
}

export function renderPostList(posts) {
  return posts.map((post) => '    <li>\n' +
    '      <time datetime="' + escapeHtml(post.pubDate) + '">' + escapeHtml(formatDate(post.pubDate)) + '</time>\n' +
    '      <a href="/blog/' + escapeHtml(post.slug) + '/">' + escapeHtml(post.title) + '</a>\n' +
    '    </li>').join('\n');
}

export function replaceWritingsRegion(html, items) {
  const pattern = /<!-- WRITINGS:START -->([\s\S]*?)<!-- WRITINGS:END -->/g;
  const matches = [...html.matchAll(pattern)];
  if (matches.length !== 1) throw new Error('index.html must contain exactly one Writings marker pair.');
  return html.replace(pattern, '<!-- WRITINGS:START -->\n' + items + '\n    <!-- WRITINGS:END -->');
}
