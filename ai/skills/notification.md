# Notification Skill

## Purpose

Build notification, messaging, and user preference systems.

---

## Supported Channels

* Database
* Email
* SMS
* Push Notification
* WhatsApp
* Real-Time Notification
* Webhook
* In-App Notification

---

## Admin Features

* Provider Management
* Provider Credentials
* Channel Enable/Disable
* Event-Based Notification Settings
* Template Management
* Queue Configuration
* Retry Configuration
* Failed Notification Logs
* Test Notification

---

## User Features

* Email Preference
* SMS Preference
* Push Preference
* WhatsApp Preference
* Event-Based Preferences
* Quiet Hours
* Language Preference

---

## Common Events

* Order Confirmation
* Shipping Update
* Payment Success
* Payment Failed
* Refund Update
* New Message
* Offer Promotion
* Subscription Update
* Security Alert

---

## Suggested Architecture

Event
→ Notification
→ Channel
→ Queue
→ Provider

---

## Required Components

### Backend

* Notification Service
* Provider Manager
* Template Manager
* Notification Logs
* User Preferences

### Frontend

* Notification Settings
* Provider Settings
* Template Editor
* Notification Logs
* User Preference Page
* Real-Time Notification Dropdown

---

## Output

Reuse Laravel Notification features whenever possible.

Support multiple channels, providers, templates, and user preferences.
