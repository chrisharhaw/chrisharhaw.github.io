# chrisharhaw.github.io

The source for [chrisharhaw.github.io](https://chrisharhaw.github.io): a personal academic site with old-newsprint typography. It is a plain [Jekyll](https://jekyllrb.com) site, so GitHub Pages builds it automatically on every push. There is no build step to run.

## Where things live

| To change…                            | Edit                                                    |
| ------------------------------------- | ------------------------------------------------------- |
| Name, email, job, photo, social links | `_config.yml` (`author:` and `links:`)                  |
| Homepage bio                          | `index.html` (the `bio` paragraphs)                     |
| Homepage news list                    | `_data/news.yml`                                        |
| CV: AI safety work, experience, education, skills, interests | `_data/cv.yml` (also feeds the front & research pages) |
| Research page                         | `research.html`                                         |
| A publication                         | a file in `_publications/`                              |
| A talk                                | a file in `_talks/`                                     |
| A blog post                           | a file in `_posts/`                                     |
| Colours, fonts, layout                | `assets/css/herald.css` (tokens at the top)             |
| Dark mode, halftone lens, etc.        | `assets/js/herald.js`                                   |

Publications and talks feed the front page, their own pages **and** the CV automatically, so you add each one exactly once.

### Add a publication

Create `_publications/2026-my-paper.md`:

```markdown
---
title: "The real title of the paper"
authors: "C. Harvey-Hawes, A. N. Other & B. Someone"
venue: "Physical Review D"
venue_short: "Phys. Rev. D"
citation: "112, 044012"          # volume, article/pages (optional)
date: 2026-05-01
doi: "10.1103/xxxx"              # optional
arxiv: "2605.01234"              # optional
pdf: "/files/my-paper.pdf"       # optional: put the PDF in /files
bibtex: "/files/my-paper.bib"    # optional
---
The abstract goes here. Inline maths works with $$\Lambda$$CDM.
```

### Add a talk

Create `_talks/2026-03-somewhere.md`:

```markdown
---
title: "Title of the talk"
type: "Seminar"                  # Seminar, Conference talk, Workshop talk, Colloquium…
venue: "Department of Physics, Some University"
date: 2026-03-01
location: "City, Country"        # use "Online" for virtual talks
slides: ""                       # optional, e.g. "/files/slides.pdf"
---
```

### Write a blog post

Create `_posts/YYYY-MM-DD-short-name.md`:

```markdown
---
title: "Title of the post"
subtitle: "An optional one-line subtitle."
tags: [lensing, explainer]
math: true                       # only if you use LaTeX
---
Opening paragraph (gets the drop cap and is used as the excerpt).

<!--more-->

The rest of the post, in Markdown.
```

Delete or rewrite the starter post `_posts/2026-12-20-a-new-website.md`.

### CV as a PDF

The `/cv/` page has a **Print / save as PDF** button. The print stylesheet turns the page into a clean two-page CV. If you'd rather offer your own PDF, drop it in `files/` and set `links.cv_pdf` in `_config.yml`; a "Download PDF" button then appears.

## Preview locally (optional)

```bash
bundle install
```

```bash
bundle exec jekyll serve
```

Then open <http://localhost:4000>.
