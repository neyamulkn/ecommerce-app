# API Rules

## General Rules

* Use routes under `/api/...`.
* Use FormRequest classes for request validation.
* Use API Resources for single records.
* Use Resource Collections for collections and paginated results.
* Keep Controllers thin.
* Controllers should handle request and response only.
* Move business logic to Service classes.
* Return consistent JSON responses.
* Use proper HTTP status codes.
* Paginate listing endpoints when datasets can grow.
* Never return large datasets without pagination unless the endpoint explicitly requires it.
* Reuse existing API, Service, Resource, and response patterns before introducing new ones.

---

## Success Response

Use the project's standard success response structure.

```json
{
  "success": true,
  "message": "Operation successful.",
  "data": {}
}
```

---

## Error Response

```json
{
  "success": false,
  "message": "Something went wrong.",
  "errors": {}
}
```

---

## Paginated Response
Add pagination links only when the frontend or existing project pattern requires them.
```json
{
  "success": true,
  "message": "Data retrieved successfully.",
  "data": [],
  "meta": {
    "current_page": 1,
    "last_page": 10,
    "per_page": 20,
    "total": 195
  }
}
```


---

## Status Codes

* 200 : Success
* 201 : Created
* 204 : No Content
* 400 : Bad Request
* 401 : Unauthenticated
* 403 : Forbidden
* 404 : Not Found
* 422 : Validation Error
* 429 : Too Many Requests
* 500 : Internal Server Error
