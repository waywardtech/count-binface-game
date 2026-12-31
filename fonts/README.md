# Fonts

The cabinet used to pull both faces from Google Fonts. It no longer talks to
anyone: the two subsets live here, and `embed.py` writes them into
`index.html` as `data:` URIs.

| File | Face | Licence |
| --- | --- | --- |
| `press-start-2p-latin.woff2` | Press Start 2P — the arcade face | [OFL 1.1](OFL-PressStart2P.txt) |
| `vt323-latin.woff2` | VT323 — the teletext face | [OFL 1.1](OFL-VT323.txt) |

These two files are the source. The page does not load them at runtime — it
carries its own copy, which is why `index.html` is ~51 KB rather than ~10 KB.
After replacing or re-subsetting either file, regenerate the page:

```bash
python fonts/embed.py
```

## Why embedded rather than linked

A linked font is a CORS-restricted subresource, so whether it loads when
someone opens `index.html` straight off disk depends on the browser. A `data:`
URI has no origin to check. Embedding means the cabinet renders identically
over HTTPS, over a local server and from a `file://` path — which is what the
downloadable zip promises, and it is the whole reason that zip exists.

It also means the page has **no third-party dependency at all**: nothing to go
down, nothing to go stale, and no visitor's browser contacting anyone but the
host they chose to visit.

## Why only the latin subset

The only non-ASCII glyph drawn to the canvas is `£`, which sits in the latin
range. The triangles in the controls legend (`◀ ▶ ▲`) are outside every subset
Google publishes, so they fell back to a system face before this change and
still do — self-hosting changed nothing for them.

The SIL Open Font License permits redistribution; the full text of each
licence is in the file beside the font it covers.
