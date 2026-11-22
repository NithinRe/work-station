# Third-party notices

Work Station itself is MIT-licensed (see `LICENSE`). This repository does not
include copies of other projects' code: the packages below are downloaded
when you install the app (`pip install`, `npm ci`). The frontend build
(`npm run build`) bundles the frontend packages and fonts into
`frontend/dist/`, and their licenses still apply to anyone who redistributes
that build. All are permissive and compatible with MIT.

## Backend (Python)

| Package | License |
|---|---|
| Flask (with Werkzeug, Jinja2, Click, ItsDangerous, MarkupSafe) | BSD-3-Clause |
| Blinker | MIT |
| Waitress | Zope Public License 2.1 |

## Frontend (npm)

| Package | License |
|---|---|
| Angular (`@angular/*`, including Material and CDK) | MIT |
| RxJS | Apache-2.0 |
| tslib | 0BSD |
| Material Symbols icon font (`@material-symbols/font-400`) | Apache-2.0 |

## Fonts

Bundled with the app so it works offline. Each font is licensed under the
SIL Open Font License 1.1 (OFL-1.1), which allows bundling it with any
software but not selling the font on its own.

| Font | Package |
|---|---|
| Inter | `@fontsource-variable/inter` |
| Newsreader | `@fontsource-variable/newsreader` |
| JetBrains Mono | `@fontsource-variable/jetbrains-mono` |

The full license text of each package is in its folder after installing
(for example `frontend/node_modules/<package>/LICENSE`).
