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
