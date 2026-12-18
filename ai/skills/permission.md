# Permission Skill

## Purpose

Build role, permission, module access, subscription access, and panel access systems.

---

## Supported Panels

* Super Admin
* Admin
* Merchant / Seller
* Customer / User

---

## Core Concepts

* Roles
* Permissions
* Module Access
* Panel Access
* Subscription Access
* Menu Visibility
* API Authorization

---

## Features

* Role Management
* Permission Management
* User Role Assignment
* Module Enable/Disable
* Panel-Based Access Control
* Subscription/Package-Based Access
* Menu Visibility Control
* API Permission Checks

---

## Authorization Principles

* Always enforce permissions in backend.
* Frontend permissions only control UI visibility.
* Never rely only on frontend checks.
* Support multi-role users.
* Super Admin should have full access.
* Protect critical system actions.

---

## Implementation Checklist

### Backend

* Middleware protection
* Permission checks
* Policy checks when appropriate
* Role-Permission relationships
* Module access validation
* Subscription access validation
* Safe Super Admin bypass

### Frontend

* Hide unauthorized menus
* Hide unauthorized actions
* Route protection
* 403 page handling

---

## Output

Follow existing project permission architecture.

Permissions must be enforced in backend even when hidden in frontend.
