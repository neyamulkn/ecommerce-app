# Search Skill

## Purpose

Build searchable, filterable, and sortable data listings.

---

## Supported Providers

* Database Search (Default)
* Meilisearch
* Algolia

---

## Provider Strategy

* Database search must always be available.
* Admin can select active search provider.
* Fallback to database search if provider fails.
* Provider credentials must be configurable from admin panel.
* Show warning when provider is not configured.

---

## Search Features

* Keyword Search
* Category Search
* Brand Search
* User Search
* Status Filter
* Date Range Filter
* Sorting
* Pagination
* Search Logs (optional)

---

## Supported Sorting

* Latest
* Oldest
* Name
* Price
* Custom Fields

---

## Frontend Features

- Use existing DataTableFilters helper for filtering
- Use existing DataTablePagination helper for pagination
- Search Input
- Debounce Search
- Filter Panel
- Sort Dropdown
- Reset Filters
- Loading State
- Empty State

---

## Backend Checklist

* Search implemented
* Filters implemented
* Sorting implemented
* Pagination implemented
* Provider fallback implemented
* Search provider settings implemented

---

## Output

Follow existing project filter, pagination, and search architecture.

Always support database search as fallback.
