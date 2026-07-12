# CQL Clarity

A browser-based tool that turns pasted **Clinical Quality Language (CQL)** into a
plain-English breakdown for business users — plus lightweight learning material.
It is a **structural reader, not a compiler**: it never claims your CQL is valid,
and it clearly separates what it *detected*, what it *inferred*, and what it
*cannot determine*.

## Run it

**Locally:** double-click `index.html` (or open it in any browser). It needs an
internet connection the first time to load Tailwind/fonts from a CDN, same as the
original prototype.

**Host it online:** upload the whole `cql/` folder to any static host
(GitHub Pages, Netlify, Cloudflare Pages, S3, …). No build step or server code —
`index.html`, `analyzer.js`, and `app.js` are all that's needed. Everything runs
in the visitor's browser; no CQL ever leaves their machine.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page shell, layout, navigation |
| `app.js` | UI rendering (all untrusted values HTML-escaped) |
| `analyzer.js` | Pure analysis engine — no DOM, unit-testable |
| `analyzer.test.js` | Node test suite for the engine |

## Tests

```sh
npm test          # from the repo root
# or:
node --test cql/analyzer.test.js
```

The suite covers the acceptance criteria from the enhancement guide: define
extraction edge cases (including the final define and functions after defines),
dependency and unresolved/circular-reference detection, boolean-structure
translation, timing windows, CRLF/LF handling, and that malicious HTML input is
rendered as text.

## What it does (this release)

**Safety & correctness**
- All user content is HTML-escaped (`CQLAnalyzer.escapeHTML`) — pasted
  `<script>` / `<img onerror>` render as text, never execute.
- Robust `define` extraction via a scanner (no invalid `\Z` regex); comments and
  string literals are ignored so keywords inside them don't create phantoms.
- Source line tracking; every finding links back to and highlights its line.
- Real, calculated activity stats — no fabricated streaks or counts.

**Explainability (for business users)**
- Structured definition cards: inferred return type, resources, value sets,
  timing, dependencies, confidence, source lines.
- **Boolean logic in plain English** — `ALL of…`, `AT LEAST ONE of…`,
  `There is NO…`, correctly nested by parentheses.
- **Population flow** narrative (Initial Population → Denominator → Numerator …).
- **Temporal interpretation** of follow-up windows.
- **Review flags** with severity (Info / Review / High) and *why it matters*.
- Evidence separation (Detected / Inferred / Not determined) with a confidence
  indicator, and an honest **Validation** panel.
- Export as **Markdown** or **JSON**; save/reopen/search a local **My Library**.

## Not included yet (see the enhancement guide)

Real CQL→ELM compilation, execution, value-set validation, AI-enhanced narrative,
and version comparison. The analyzer already emits a structured object that a
future compiler or AI layer can consume without changing the UI.
