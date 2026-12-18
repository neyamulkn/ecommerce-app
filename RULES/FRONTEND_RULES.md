# Frontend Rules

## Stack

* Use React 19 with Vite.
* Use Tailwind CSS.
* Wite next js style code and Follow existing project structure and patterns.

---

## Forms

* For create and edit forms, use existing validation helpers and hooks.
* Reuse existing form components whenever possible.
* Keep validation logic consistent across the application.
* Show validation errors properly.

---

## Data Listing

* Use DataTableFilters for filtering.
* Use DataTablePagination for pagination.
* Use existing table components whenever possible.
* Support loading, empty, and error states.

---

## API Integration

* Keep API calls inside service files.
* Do not place API logic inside page components.
* Reuse existing service methods whenever possible.
* Handle API errors consistently.

---

## Components

* Prefer reusable components.
* Avoid duplicate UI implementations.
* Keep components small and focused.
* Split large pages into reusable components.

Use existing components when applicable:

* Buttons
* ConfirmAlertModal
* ModalFormProvider
* Modal
* DataTable
* Form Components
* Loading Components

Follow existing implementations from Ecommerce and CRM modules.

---

## Performance

* Use lazy loading for large pages.
* Avoid unnecessary re-renders.
* Use useMemo only when beneficial.
* Use useCallback only when beneficial.
* Use page-level loading skeletons.
* Avoid unnecessary state updates.

### Storefront speed

Most shoppers are on phones, so the public storefront has a size budget.

* `npm run build` ends with `resources/js/build-tools/storefront-budget.mjs`. It fails when the storefront's first-load JS or CSS (gzip) passes its limit, and lists the biggest files. Fix the import; raise a limit only on purpose.
* Add every storefront and customer-portal page to its routes with `lazy(() => import(...))`.
* Do not import heavy libraries (editors, charts, sanitizers, date pickers, admin tables) into code every page loads: the header, footer, layouts, product card, `frontendSharedModules.js`. Load them lazily where they are used.
* Do not force a library into one shared chunk in `vite.config.js` `manualChunks` if the admin uses much more of it than the storefront (for example `lucide-react`): the storefront would download the admin's part too.
* The storefront has its own Tailwind build (`resources/js/frontend/assets/styles/storefront.css`, sources in `tailwind.storefront.config.cjs`). Put storefront code in a folder that config scans (`resources/js/frontend`, `customer-portal`, `shared`, `components`, `themes`, or a module's `Resources/js/frontend`, `customer-portal`, `components`, `shared`); otherwise its styles are missing on the live site without any build error.
* Show local product and content images with `responsiveImageProps()` from `@/shared/responsiveImage`, with `sizes` set to the width the image is shown at, so phones get small WebP copies.

## Themes and Page-Builder Widgets

* Before changing a theme or widget, read [Frontend Widget Guide](../ai/skills/frontend_widgets.md).
* Render section structure and ordinary content directly; do not gate every section behind scrolling.
* For optional API-powered content widgets, reuse `useNearViewport` to delay data fetching until near the viewport. Keep essential page/search/form data immediate.
* Determine loading from the widget's actual position, not its type, section index, or a fixed device assumption. Any widget may be moved to the top by the builder.
* Keep loaded content mounted when scrolling away. Each widget handles its own loading, empty, and error states.
* Respect saved mobile/tablet/desktop settings on the public site and in builder preview. Constrain widths to the available space.
* Keep implementation small: reuse services, loading components, and hooks; add complexity only for a measured need.

---

## User Experience

* Show toast messages for success and error actions.
* Provide loading indicators for async operations.
* Every button and link should have a meaningful title.
* Provide proper empty states.
* Provide confirmation before destructive actions.

---

## Permissions

* Hide unauthorized menus.
* Hide unauthorized buttons and actions.
* Protect restricted routes.
* Show 403 page for unauthorized access.
* Never rely only on frontend permissions.

---

## Folder Structure

resources/js/

backend/

* pages/
* components/
* services/
* routes/
* hooks/
* layouts/

frontend/

* pages/
* components/
* services/
* routes/
* hooks/
* layouts/

Follow the existing folder structure unless explicitly instructed otherwise.
