# FoveaNav project website

This repository hosts the FoveaNav project website, including the paper PDF and
edited demonstration videos. The author list and profile links are in `dist/site-data.js`.

- Website: <https://foveanav.github.io/>
- Repository: <https://github.com/foveanav/foveanav.github.io>

## Access and indexing

The intended release is publicly accessible without advertising the link yet.
The page requests `noindex, nofollow` from search engines. This is a request,
not access control: anyone with the URL can access and share the website and
its assets. A private GitHub repository does **not** normally make its Pages
website private. GitHub documents the distinction in
[its Pages setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Website changes pushed to `main` deploy automatically. The workflow also
supports manual deployment; README-only changes do not trigger it. Keep the
indexing request until wider release is intended; then remove the robots meta
tag from `dist/index.html` and deploy the update.

## Preview locally

From this folder:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8000>. Stop with Ctrl+C. No build or package installation
is required.

At `/preview/desktop.html?device=mobile`, scroll the live 390 × 844 page or switch to either 1440 × 900 desktop cover.

To check timestamp buttons with real video decoding, run
`node scripts/check-moments.cjs` (Node 22+ and Google Chrome required).
This checks all five synchronized demonstrations, cold loads, rapid clicks, paused frames, the visual evidence panels, English films, chapter selection, and device switching.

## Update the published site

1. Edit the files in `dist/`, preview locally, then commit and push the changes
   to `main`. Keep the `noindex, nofollow` meta tag in `dist/index.html`.
2. Track the automatic deployment in [Actions → Publish FoveaNav to GitHub Pages](https://github.com/foveanav/foveanav.github.io/actions/workflows/pages.yml),
   or choose **Run workflow** on `main` to deploy manually.
3. Wait for the deployment to succeed, then check the website.

**Settings → Pages → Build and deployment → Source** is configured as
**GitHub Actions**. Only `dist/` is included in the deployed website.

All media links are relative, so project URLs with a repository subpath work.
The workflow obtains the site's actual `base_url` from
[`actions/configure-pages`](https://github.com/actions/configure-pages/blob/v5/action.yml)
and fills the canonical and social-sharing URLs automatically. Private-hosting
URLs and hosting identifiers are not included.

## Files to edit

| File | Purpose |
| --- | --- |
| `dist/index.html` | Page structure and text |
| `dist/styles.css` | Base layout and component styles |
| `dist/clarity.css` | Self-hosted Inter typography, shared scene height, and a photographic cover inspired by [Academic Project Astro](https://research-template.roman.technology/) |
| `dist/focus-demos.css`, `dist/focus-results.css` | Responsive layouts for the interactive demos and results |
| `dist/app.js` | In-view playback, timestamp selection, and page interactions |
| `dist/video-player.js`, `dist/video-player.css` | Shared video controls |
| `dist/site-data.js` | Results, authors, profile links, and other publication metadata |
| `dist/assets/` | Paper, videos, posters, figures, and transcript |
| `.github/workflows/pages.yml` | Manual deployment workflow |
| `scripts/set-pages-url.py` | Deployment-specific canonical and sharing URLs |

The original research code, training data, model checkpoints, raw recordings,
private hosting configuration, and edit-provenance files are not part of this
website package.

The English design film opens from `#method` and the experiments film from `#results`. Both include on-screen English captions. Match the chapters in `dist/app.js` to the timecodes in `dist/assets/media/design-en.txt` and `experiments-en.txt` when replacing the videos.
