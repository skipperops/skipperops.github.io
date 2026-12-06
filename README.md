# Soe Thiha — personal website and Markdown blog

This repository publishes the portfolio and blog as static HTML and CSS. Node.js is used only by GitHub Actions during the build. Visitors do not need JavaScript to read articles.

## Write a new article

Create a Markdown file under `content/posts/`. Use this filename format:

`YYYY-MM-DD-article-slug.md`

Example: `content/posts/2026-12-06-linux-text-processing.md`

Start the file with one H1 heading. That heading becomes the article title; the date and URL slug come from the filename.

```markdown
# Understanding Linux Text Processing

Linux provides several useful tools for working with text.

## grep

Write your article here using Markdown.

## sed

More content...
```

There is no YAML front matter to write for new articles. The build validates the filename date, slug, and first H1 title. Invalid posts fail the build rather than silently disappearing.

### Existing AWS SAA article

The migrated `content/posts/aws-saa-experience.md` retains its original YAML front matter and Markdown body. This preserves the original title, description, tags, and publication date (`2026-10-08`). The build supports this legacy format for that existing article. Its URL remains `/blog/aws-saa-experience/`.

## Article images

Put image files in `public/images/` and reference them with a root-relative Markdown URL:

```markdown
![Terminal output](/images/terminal-output.png)
```

The build copies `public/` into the published site root. Use descriptive alt text for meaningful images.

## Generated URLs

- Blog archive: `https://yul1ux.github.io/blog/`
- Article: `https://yul1ux.github.io/blog/article-slug/`

The homepage Writings list and blog archive are generated from the same Markdown articles, newest first. The homepage's existing design and all content outside the Writings generation markers are preserved.

## Publishing

You do not need to run a local build when publishing:

1. Add or edit a Markdown file under `content/posts/`.
2. Commit and push to `main`.
3. GitHub Actions installs dependencies, runs tests, builds `_site/`, and deploys it to GitHub Pages.

Pull requests run the tests and build but do not deploy. A manual workflow run is also available in the Actions tab; only runs on `main` deploy.

Example:

```bash
git add content/posts/2026-12-06-linux-text-processing.md
git commit -m "Add Linux text processing article"
git push origin main
```

## Optional local checks

Node.js 26 is used by CI. For local development, run:

```bash
npm install
npm test
npm run build
```

Generated files are written to `_site/` and ignored by Git. Never edit `_site/` directly; edit Markdown, templates, CSS, or the source `index.html` instead.

## GitHub Pages setup

In the repository, open **Settings → Pages → Build and deployment** and choose **GitHub Actions** as the source if it is not already selected. The workflow uses the `github-pages` environment and does not require a personal access token or custom repository secrets.