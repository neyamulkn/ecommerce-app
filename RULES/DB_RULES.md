# Database Rules

## Migration Rules

* Use migrations for all schema changes.
* Use plural snake_case table names.
* Use snake_case column names.
* Use foreign keys where appropriate.
* Add indexes for searchable and filterable columns.
* Use decimal for money values.
* Use json only for flexible configuration data.
* Use soft deletes for restorable records.
* Add timestamps unless intentionally omitted.
* Never modify production data directly without migrations.

---

## Schema Design Rules

* Normalize data when appropriate.
* Avoid duplicated data.
* Use lookup/reference tables when needed.
* Store UTC datetime values.
* Use enum only when values are stable.
* Prefer foreign keys over storing raw IDs without constraints.

---

## Indexing Rules

* Add indexes for foreign keys.
* Add indexes for status columns.
* Add indexes for slug columns.
* Add indexes for email columns.
* Add indexes for frequently filtered columns.
* Add indexes for frequently sorted columns.
* Review composite indexes for heavy queries.

---

## Relationship Rules

* Define model relationships clearly.
* Use pivot tables for many-to-many relationships.
* Use alphabetical naming for pivot tables where possible.
* Use cascading rules intentionally.
* Avoid unnecessary relationship nesting.
