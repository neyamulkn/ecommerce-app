# AGENTS.md

## Project Overview

This is a modular Ecommerce and Multi-Seller platform built with Laravel 12 and React 19.

Laravel serves the API and React applications from the same codebase.

---

## Mandatory Reading Order

Before making changes, read:

1. SKILLS.md
2. RULES/API_RULES.md
3. RULES/DB_RULES.md
4. RULES/SECURITY_RULES.md
5. RULES/FRONTEND_RULES.md
6. RULES/PERFORMANCE_RULES.md
7. RULES/TESTING_RULES.md

If the task matches a skill, also read the related file from:

`ai/skills/`

---

## Skill Loading

* Read only skills directly related to the current task.
* Do not load unrelated skills.
* Load the minimum number of skills required.
* Stop reading additional skills once sufficient context is available.

---

## Core Principles

* Follow Laravel 12 best practices.
* Follow PSR-12 coding standards.
* Keep backward compatibility.
* Do not remove existing functionality without approval.
* Prefer simple, maintainable solutions.
* Write advance, clean, simplify, reusable, scalable code.
* Use meaningful naming conventions.
* Reuse existing code before creating new code.
* Make the smallest safe change possible.

---

## Repository Navigation Rules

Before making changes:

* Identify the minimum required files.
* Read only files directly related to the task.
* Stop exploring once enough context is available.
* Avoid unrelated modules.
* Avoid repository-wide analysis unless explicitly requested.

Never:

* Scan the entire repository unless explicitly requested.
* Perform repository-wide refactoring unless explicitly requested.
* Modify unrelated modules.
* Read excessive files when fewer files are sufficient.

---

## Architecture Rules

### Backend

* Keep Controllers thin.
* Move business logic to Service classes.
* Use FormRequest for validation.
* Use API Resources where applicable.
* Use ApiResponse standards for API responses.
* Use Middleware and Policies for authorization.
* Use database transactions for critical operations.
* Prefer dependency injection.

### Reuse Before Creating

Before creating new code:

* Reuse existing Services.
* Reuse existing Components.
* Reuse existing Helpers.
* Reuse existing Traits.
* Reuse existing Utilities.
* Prefer extending existing implementations over creating new ones.

Avoid duplicate implementations whenever possible.

---

## Priority Order

When instructions conflict, follow:

1. RULES/*
2. SKILLS.md
3. AGENTS.md

Always follow the highest priority instruction.

---

## Goal

Make focused, minimal, safe changes while preserving existing architecture and functionality.
