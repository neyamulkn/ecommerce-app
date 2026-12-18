# API Skill

## Purpose

Create or update API endpoints following project architecture and API rules.

---

## Required Reading

Before implementation:

1. AGENTS.md
2. RULES/API_RULES.md
3. RULES/SECURITY_RULES.md
4. RULES/PERFORMANCE_RULES.md

---

## Workflow

1. Locate existing API route structure.
2. Use existing module patterns.
3. Create or update route.
4. Create FormRequest for validation.
5. Create or update Controller method.
6. Keep Controller thin.
7. Move business logic to Service classes.
8. Reuse existing Services when possible.
9. Add authorization checks when required.
10. Return response using API Resource or Resource Collection.
11. Follow standard API response format.
12. Handle exceptions properly.

---

## API Structure

Preferred flow:

Route
→ FormRequest
→ Controller
→ Service
→ Resource
→ Response

---

## Checklist

* Route created or updated
* Validation added
* Service used
* Resource used
* Authorization checked
* API response format followed
* Error handling implemented
* Existing architecture preserved
* No duplicate logic introduced
