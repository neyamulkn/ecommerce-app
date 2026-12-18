# Optional frontend themes

The reusable application core works without a theme package. `default` is a virtual
theme value and falls back to the built-in frontend and Page Builder components.

The lightweight runtime in `resources/js/frontend/theme/` is part of the reusable
frontend core; it discovers and resolves optional themes. Actual installable theme
packages live in `resources/js/themes/` and may be omitted from projects that do not
need a custom theme.

## Global theme structure

Global themes control the public shell and may override or add core builder sections.
Only folders that contain actual files are required.

```text
resources/js/themes/Gofly/
|-- theme.json
|-- layouts/
|   |-- MainLayout.jsx
|   `-- partials/
|       |-- Header.jsx
|       `-- Footer.jsx
|-- components/
|-- widgets/
|-- builder/
|   |-- widgetList.js
|   `-- settings/
|       |-- contents/
|       `-- style/
`-- assets/
    |-- styles/
    |-- images/
    |-- fonts/
    `-- scripts/
```

## Theme module adapter structure

A global theme may provide module-specific pages, sections and builder controls. Keeping
these adapters inside the theme prevents a reusable module from owning client-specific
presentation code.

```text
resources/js/themes/Gofly/modules/Ecommerce/
|-- entry.js
|-- pages/
|-- widgets/
|-- components/
|-- helpers/
|-- builder/
|   |-- widgetList.js
|   `-- settings/
|       |-- contents/
|       `-- style/
`-- assets/
    `-- styles/
```

`widgets/` contains the runtime React components used by both the frontend and builder
preview. `builder/` contains builder-only registration and editing controls. Reusable
low-level controls, hooks and helpers remain in the core builder.

### Modules own their widgets; themes restyle them

A module ships every widget its pages and details templates use (for example
`Modules/<Module>/Resources/js/frontend/widgets/*.jsx`), so the site works with no theme at all,
even with `resources/js/themes/` deleted. A theme changes the look in the cheapest way that works:

1. **CSS first.** Module widgets carry a stable class (for example `.product-details-widget`) and read brand colours from
   CSS variables, so a theme restyles them from its stylesheet (see `Gofly/assets/styles/`).
2. **Same-type widget only when the markup must differ.** A theme widget with the same `type` replaces the
   module's in the builder and on the site; keep the module's content settings so saved pages still work.
3. **Never rename a widget `type`.** Saved layouts store it; a missing type is skipped on the site and shown
   as "not available" in the builder.

Shared helpers belong in core (`@frontend/utils`, `@frontend/hooks`, `@frontend/components`), never in a
theme, so modules can use them.

Module data pages resolve from the matching active module theme first and then fall back
to `Modules/{Module}/Resources/js/frontend/pages/`. Themes only need to provide the pages
whose presentation they intentionally override.

Module-owned public URLs are registered in
`Modules/{Module}/Resources/js/frontend/routes.js`. These data-only manifests declare
`path`, `page`, and optional component `props`; the core frontend discovers enabled
module manifests and renders their routes inside the main frontend layout automatically.
Themes override resolved module page components but never own or change URLs.

## Resolution order

The Page Builder and frontend resolve components in this order:

1. Built-in core fallback
2. Active global theme
3. Enabled module fallback
4. Matching adapter from the active theme

Later matching widget or section types override earlier definitions. A missing optional
theme folder therefore falls back safely to the built-in implementation.

## Header, footer and menus

The core `frontend/layouts/MainLayout.jsx` resolves the active theme layout and renders
its own minimal Header/Outlet/Footer fallback when no matching theme layout exists.
Every theme owns its complete layout and keeps layout-specific Header/Footer components
under `layouts/partials/`. Reusable Logo, Icon and other UI elements remain in
`components/`.

Menu structure belongs to Menu Builder. Theme layout partials render the selected menu
locations and presentation settings.

Installing, removing or renaming theme source files requires a frontend asset rebuild.

## Layouts, demo content and themes

A theme owns its own page layouts, footer/header templates and header menu. Switching
theme never changes another theme's layouts: when a theme is activated, only what it does
not have yet is copied from the previous theme, and the admin's pages are never replaced.

Ship demo content in the theme's `demo/` folder, one file per page and per template so git
diffs stay small:

```text
demo/
|-- menus.json
|-- pages/<slug>.json
`-- templates/<context>.<locale>.json
```

Build it in the page builder under the theme, then export and re-import it with:

```text
php artisan theme:demo export <ThemeKey>
php artisan theme:demo import <ThemeKey> [--replace] [--only=menus,pages,templates]
```

`--replace` rebuilds what the theme already has; `--only=templates,menus` refreshes a
theme's footer and menus without touching pages. A full export rewrites the whole folder
(and removes pages the theme no longer has); `--pages=about` writes only `pages/about.json`.
A footer widget's `menu_id` is exported as `@menu:<title>` so the files work on any site.

## Screenshots

The admin theme gallery and the theme store show a theme's pages from its `screenshots/` folder:
`01-home.webp` (full page) with `thumbs/01-home.webp` (first screen, small); the first one is the card cover.
List the pages in `theme.json`, a path ending in `/*` follows the list page's first details link:

```json
"screenshots": [
    { "name": "home", "label": "Home", "path": "/" },
    { "name": "product-details", "label": "Product details", "path": "/products/*" }
]
```

Capture them on a site with good demo content (uses the installed Chrome or Edge). The theme does not need to
be active: the script opens the theme's preview, which only its own headless browser sees. The site is APP_URL
from `.env` (`--base=` for another).

```text
npm run theme:screenshots                        the active theme
npm run theme:screenshots Gofly                  a theme by name (or --theme=Gofly)
npm run theme:screenshots Gofly --pages=home,products
```

Without a `screenshots` list the home page and the main pages linked from its menu are captured (empty pages
are skipped).

The script replaces only the pages it captures; other files in `screenshots/` stay. Screenshots can also be
added by hand: name them `NN-name.(webp|png|jpg)` (lowercase letters, numbers and hyphens), put a first-screen
copy of about 576×360 under the same name in `thumbs/` for a light card, and mark a hand-made page
`"manual": true` in `theme.json` so the script never overwrites it (a designed cover, for example). Without a
`label`, a page is named after its file.

## Publishing a theme to the store

The ZIP uploaded to the portal (Packages > Type: Theme) must contain, in one folder:

```text
<ThemeKey>/
|-- theme.json        key, name, version (required), description, author
|-- dist/             built assets with dist/manifest.json (kind "theme", same key and version)
|-- demo/             optional demo content (menus.json, pages/, templates/)
|-- screenshots/      optional page screenshots (shown in the store before installing)
`-- screenshot.png    optional preview shown in the admin
```

Build first: `node resources/js/build-packages/build-runtime-packages.mjs --theme=<ThemeKey>`.
Themes build as ES modules (`"format": "es"` in `dist/manifest.json`): the layout loads with the
theme, while pages, widgets and builder settings are separate chunks downloaded the first time they
render, and fonts/images are emitted as files instead of being inlined. Older IIFE theme builds
(no `format`) still load.
The `version` in `theme.json` and `dist/manifest.json` must match. Themes that ship with the
application are never overwritten by a store package, and a store theme whose source is
checked out in local development is not replaced either.
