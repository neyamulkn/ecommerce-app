## Database

* Avoid N+1 queries.
* Use eager loading when appropriate.
* Add indexes for frequently filtered columns.
* Add indexes for foreign keys.
* Avoid unnecessary joins.
* Avoid SELECT * when not required.
* Use pagination for large datasets.
* Use chunking or cursor-based processing for large background datasets.
* Do not load entire large datasets into memory when processing can be incremental.

## Caching

* Cache frequently accessed settings.
* Cache menu structures when appropriate.
* Cache expensive queries when beneficial.
* Invalidate cache properly after updates.
* Do not cache highly mutable financial, inventory, or transactional data unless the consistency strategy is explicitly defined.

## API

* Paginate large collections.
* Avoid returning excessive payloads.
* Use API Resources to control output.

## React

* Avoid unnecessary re-renders.
* Lazy load large components.
* Split large pages into reusable components.
* Memoize expensive computations when needed.
* Do not add memoization everywhere; use it only when it provides a measurable or clear benefit.

## File Operations

* Stream large downloads when possible.
* Process large files in chunks.
* Avoid loading large files entirely into memory.

## Background Processing

* Use queues for heavy operations.
* Use jobs for email sending.
* Use jobs for imports and exports.
* Use jobs for report generation.
* Keep user-facing requests fast by moving noncritical heavy work to background jobs.
* Make retryable jobs idempotent when duplicate execution could cause side effects.

## General

* Optimize before adding complexity.
* Measure performance before refactoring.
* Prefer simple solutions with predictable performance.
* Do not introduce caching, queues, or architectural complexity without a clear benefit.