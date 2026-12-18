# Multi Vendor Module

This module depends on Ecommerce. A seller profile links to a user account and
can own products. Seller registration, email verification, admin approval,
sign-in, and the initial dashboard are module-owned. Seller product/order
self-service, staff access, and offer submissions are not implemented yet;
`offer_submissions` remains off until those workflows and their server-side
authorization exist. Offers & Promotions stays usable by a single admin without
this module.

Seller signup is enabled by default, with email verification and admin approval
required. Admins can change these under Admin → Multi-Vendor → Seller Portal
Settings.

This module is an isolated GoFly package. Keep module-specific backend, frontend, database, translations, permissions, and configuration inside this directory.

Project-wide rules remain authoritative. Read the root `AGENTS.md`, `SKILLS.md`, and relevant files under `RULES/` before making changes.

## Structure

```text
Config/                  Fixed configuration, menus, settings, and optional sitemap source
Database/                Migrations, factories, and seeders
Http/                    Controllers, requests, middleware, and API resources
Models/                  Eloquent models and relationships
Policies/                Authorization policies
Providers/               Module service providers
Repositories/            Data-access abstractions when genuinely useful
Resources/js/backend/    Admin pages, components, routes, and services
Resources/js/frontend/   Public pages, sections, routes, services, and entry point
Resources/lang/          Backend, frontend, and shared translations
Resources/views/         Module-owned Blade views
Routes/                  Admin API, public API, and web routes
Services/                Business logic
Tests/                   Feature and unit tests
```

Create only the directories and files the module actually needs. Reuse core and module components, services, helpers, and utilities before adding new implementations.

## Backend

- Keep controllers thin and move business logic to services.
- Use Form Requests for validation and API Resources for response payloads.
- Protect server routes with middleware, policies, and permissions.
- Register every admin page in `Resources/js/backend/routes.js` with explicit `path`, `page`, `title`, and `permission` values.
- Keep API calls in frontend service files, not React page components.
- Use the shared `PageTitle` component inside a page only when its title must be dynamic. Static titles belong in the route definition.

## Frontend

- Register public routes in `Resources/js/frontend/routes.js` only when the module exposes public pages.
- Keep page and section components focused, lazy-load heavy features, and provide loading, empty, and error states.
- Use real links for crawlable navigation and keep public content accessible without authentication.
- Keep module code independent from a specific theme. Theme-specific overrides belong under the theme module adapter.

## Frontend styles and entry point

`Resources/js/frontend/entry.js` is the optional module-wide frontend entry point.

- Import module-wide shared CSS or run module-wide initialization there.
- Import component-only CSS from the component that owns it.
- Prefer Tailwind utilities when custom CSS is unnecessary.
- Never add module-specific styles to the core frontend `app.css`.
- Namespace custom selectors and CSS variables with the module slug, for example `.multi-vendor-card` and `--multi-vendor-primary`.
- If the module needs shared CSS, create `Resources/js/frontend/styles/multi-vendor.css` and import it from `entry.js`.

```js
import './styles/multi-vendor.css';
```

## Page Builder

- Put public sections under `Resources/js/frontend/sections`.
- Put widget metadata under `Resources/js/backend/builder` only when the module contributes builder widgets.
- Keep section data serializable and avoid browser-only work during initial render.
- Put theme-specific section presentation in a theme adapter instead of the module.

## Permissions and menus

- Define admin navigation in `Config/menus.php`.
- Use stable, module-prefixed permission keys.
- Enforce permissions on backend routes and APIs; hiding UI controls alone is not authorization.

## Translations

- Backend strings: `Resources/lang/backend/{locale}.json`
- Frontend strings: `Resources/lang/frontend/{locale}.json`
- Shared strings: `Resources/lang/shared/{locale}.json`
- Update `Database/Seeders/TranslationSeeder.php` when translation sources change.

## Sitemap and SEO

- Add `Config/sitemap.php` only when the module owns indexable public URLs.
- Generate the scaffold with `php artisan module:make-sitemap MultiVendor`.
- Include only canonical, public, indexable URLs and use real update timestamps.
- Page metadata must be unique and resolved on the server where possible.

## Commands

```bash
php artisan package:install multi-vendor
php artisan package:enable multi-vendor
php artisan package:disable multi-vendor
php artisan module:migrate multi-vendor
php artisan module:seed multi-vendor
npm run build
```

Run only commands relevant to the change. Do not modify generated `dist` files manually.

## Completion checklist

- Routes, permissions, menus, and translations are registered.
- Validation, authorization, and API response conventions are followed.
- Loading, empty, error, and permission-denied states are handled.
- Module styles remain isolated and active only when the module is enabled.
- Public URLs are added to the sitemap when appropriate.
- Relevant PHP syntax checks and the frontend production build pass.
