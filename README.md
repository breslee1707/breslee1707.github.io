# breslee1707.github.io

Portfolio of **Lê Ngọc Gia Huy (HuyG)**, AI Engineer at Intel and creator of [HuyG AI](https://www.tiktok.com/@huyg.ai).

Live: https://breslee1707.github.io/ and https://breslee1707.github.io/vi/

The page is a city. Every tower is one TikTok video, one floor is 100,000 views, and the clouds sit at one million, so
only the videos past a million stick out.

## Change something

| What | Where |
| :-- | :-- |
| Any text, in English and Vietnamese | `content.json` |
| View counts | `src/videos.json` (highest first), plus `sign1` to `sign3` in `content.json` and the counts in `index.html`'s JSON-LD |
| Page structure and SEO tags | `index.html`, the only template; `/vi/` is built from it |
| Colours, type, layout | `src/style.css` |
| The 3D scene | `src/city.js` (three.js) |

Covers live in `public/assets/covers`: one 768x1024 file per tower above the clouds, and `atlas.webp` for the rest
(6 columns of 320x180, in `videos.json` order).

Visitors without WebGL 2, or who ask for reduced motion or data, see the stills in `public/assets/city-*.webp`.

## Run

```bash
npm install
npm run dev
npm run build    # writes dist/, and fails if a string is missing from content.json
```

Pushing to `main` deploys to GitHub Pages.

The PDF page in the comparison is from "Direct Preference Optimization" (Rafailov et al., CC BY 4.0), rebuilt in
Vietnamese with [VI-Translate](https://github.com/breslee1707/VI-Translate).
