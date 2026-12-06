import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import {
  assertUniqueSlugs, escapeHtml, formatDate, parsePost,
  renderPostList, replaceWritingsRegion, sortPostsNewestFirst,
} from './lib/posts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');
const OUTPUT = path.join(ROOT, '_site');
const SITE = 'https://yul1ux.github.io';

const markdown = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false });

async function loadPosts() {
  let names;
  try {
    names = (await readdir(POSTS_DIR)).filter((name) => name.endsWith('.md')).sort();
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Missing content/posts directory.');
    throw error;
  }
  if (!names.length) throw new Error('No Markdown posts found in content/posts/.');
  const posts = [];
  for (const name of names) {
    const file = path.join(POSTS_DIR, name);
    posts.push(parsePost(await readFile(file, 'utf8'), file));
  }
  assertUniqueSlugs(posts);
  return sortPostsNewestFirst(posts);
}

function replaceTokens(template, tokens) {
  let result = template;
  for (const [name, value] of Object.entries(tokens)) result = result.replaceAll('{{' + name + '}}', value);
  const unresolved = result.match(/\{\{[A-Z0-9_]+\}\}/g);
  if (unresolved) throw new Error('Unresolved template tokens: ' + [...new Set(unresolved)].join(', '));
  return result;
}

function buildArticle(post, template) {
  const updated = post.updatedDate && post.updatedDate !== post.pubDate
    ? ' · Updated ' + escapeHtml(formatDate(post.updatedDate))
    : '';
  return replaceTokens(template, {
    TITLE: escapeHtml(post.title),
    DESCRIPTION: escapeHtml(post.description || post.title),
    CANONICAL_URL: SITE + '/blog/' + post.slug + '/',
    DATE_ISO: escapeHtml(post.pubDate),
    DATE_LABEL: escapeHtml(formatDate(post.pubDate)),
    UPDATED_DATE: updated,
    SLUG: escapeHtml(post.slug),
    SUMMARY: post.description ? '<p class="article-summary">' + escapeHtml(post.description) + '</p>' : '',
    CONTENT: markdown.render(post.content),
  });
}

function buildArchive(template, posts) {
  const list = renderPostList(posts);
  const marker = /<!-- POSTS:START -->([\s\S]*?)<!-- POSTS:END -->/g;
  const matches = [...template.matchAll(marker)];
  if (matches.length !== 1) throw new Error('templates/archive.html must contain exactly one POSTS marker pair.');
  return template.replace(marker, '<!-- POSTS:START -->\n' + list + '\n          <!-- POSTS:END -->');
}

async function validateGeneratedLinks() {
  const htmlFiles = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(target);
      else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(target);
    }
  }
  await walk(OUTPUT);
  const failures = [];
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const value = match[1];
      if (!value || value.startsWith('#') || value.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(value)) continue;
      const pathname = decodeURIComponent(value.split(/[?#]/, 1)[0]);
      if (!pathname) continue;
      let target = pathname.startsWith('/')
        ? path.resolve(OUTPUT, '.' + pathname)
        : path.resolve(path.dirname(file), pathname);
      if (target !== OUTPUT && !target.startsWith(OUTPUT + path.sep)) {
        failures.push(path.relative(OUTPUT, file) + ': path escapes output (' + value + ')');
        continue;
      }
      try {
        const info = await stat(target);
        if (info.isDirectory()) await stat(path.join(target, 'index.html'));
      } catch {
        if (!path.extname(target)) {
          try { await stat(path.join(target, 'index.html')); continue; } catch {}
        }
        failures.push(path.relative(OUTPUT, file) + ': missing local target (' + value + ')');
      }
    }
  }
  if (failures.length) throw new Error('Broken generated links:\n- ' + failures.join('\n- '));
}

async function build() {
  const posts = await loadPosts();
  const homepage = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const articleTemplate = await readFile(path.join(ROOT, 'templates', 'article.html'), 'utf8');
  const archiveTemplate = await readFile(path.join(ROOT, 'templates', 'archive.html'), 'utf8');

  await rm(OUTPUT, { recursive: true, force: true });
  await mkdir(OUTPUT, { recursive: true });
  await writeFile(path.join(OUTPUT, 'index.html'), replaceWritingsRegion(homepage, renderPostList(posts)), 'utf8');
  await writeFile(path.join(OUTPUT, '.nojekyll'), '', 'utf8');

  await mkdir(path.join(OUTPUT, 'blog'), { recursive: true });
  await writeFile(path.join(OUTPUT, 'blog', 'index.html'), buildArchive(archiveTemplate, posts), 'utf8');

  for (const post of posts) {
    const directory = path.join(OUTPUT, 'blog', post.slug);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'index.html'), buildArticle(post, articleTemplate), 'utf8');
  }

  try {
    await stat(path.join(ROOT, 'public'));
    await cp(path.join(ROOT, 'public'), OUTPUT, { recursive: true, force: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  await validateGeneratedLinks();
  console.log('Built ' + posts.length + ' article(s) into _site/.');
  for (const post of posts) console.log(formatDate(post.pubDate) + ' /blog/' + post.slug + '/ ' + post.title);
}

build().catch((error) => {
  console.error('\nBuild failed: ' + error.message);
  process.exitCode = 1;
});
