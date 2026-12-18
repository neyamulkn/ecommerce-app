# Offers & Promotions Module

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
- Namespace custom selectors and CSS variables with the module slug, for example `.offers-promotions-card` and `--offers-promotions-primary`.
- If the module needs shared CSS, create `Resources/js/frontend/styles/offers-promotions.css` and import it from `entry.js`.

```js
import './styles/offers-promotions.css';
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
- Generate the scaffold with `php artisan module:make-sitemap OffersPromotions`.
- Include only canonical, public, indexable URLs and use real update timestamps.
- Page metadata must be unique and resolved on the server where possible.

## Commands

```bash
php artisan module:install OffersPromotions
php artisan module:enable OffersPromotions
php artisan module:disable OffersPromotions
php artisan module:migrate OffersPromotions
php artisan module:seed OffersPromotions
npm run build
```

Run only commands relevant to the change. Do not modify generated `dist` files manually.

## Offer product participation

An offer uses one pricing mode: `automatic` (percentage/fixed discount),
`fixed_price`, `price_range`, or `discount_range`. Both range modes require
approved `offer_items`; automatic and fixed-price offers can opt into the same
product participation gate. A range item stores its own price, while a
fixed-price item inherits the offer price.
Each item may have a promotional quantity, independent of Ecommerce inventory.

Admin APIs under `/api/v1/admin/offers-promotions/offers/{offer}/items` provide
cursor-paginated listing, save/upsert, and removal. Saving as Admin approves an
item. An offer requiring participation cannot become active without an approved
item. Checkout checks both Ecommerce inventory and item promotional quantity;
orders consume the latter transactionally and cancellation releases it.

Seller submissions remain disabled until Ecommerce products have a reliable
seller-ownership mapping and seller authorization. Do not enable the feature flag
or expose these Admin routes to sellers before that adapter exists.

Customer-restricted offers are accessible through their direct `/offers/{slug}`
link after customer eligibility is checked. The public `/offers` listing only
shows offers available to everyone; it must not reveal private audience names.

### Reproducible Offer demo data

The performance dataset is intentionally not part of the normal module install. Run it only in a
local or staging environment when testing large selectors and the public Offer catalog:

```bash
php artisan db:seed --class="Modules\\OffersPromotions\\Database\\Seeders\\OfferDemoSeeder"
```

It creates or refreshes 120 products, 120 customers, manual and dynamic collections, static and
dynamic audiences, and public/VIP examples of the three current Offer types. The public pagination URL is
`/offers/demo-mega-offer`.

## Adding an offer type

Offer types share one model, CRUD, target system, pricing pipeline, usage ledger, and admin form.
Do not create a second Offer controller or table for a new type.

1. Add a handler implementing `Contracts/OfferTypeHandler.php`.
2. Register it under `offer_types` in `Config/config.php`.
3. Describe type-specific admin inputs through `settings_fields` in that config entry.
4. Keep only genuinely type-specific qualification or benefit logic in the handler.

The registry automatically supplies validation, setting sanitization, API metadata, form fields,
and optional menu shortcuts. Shared product/customer targeting and conflict resolution remain in
the engine.

## Completion checklist

- Routes, permissions, menus, and translations are registered.
- Validation, authorization, and API response conventions are followed.
- Loading, empty, error, and permission-denied states are handled.
- Module styles remain isolated and active only when the module is enabled.
- Public URLs are added to the sitemap when appropriate.
- Relevant PHP syntax checks and the frontend production build pass.
