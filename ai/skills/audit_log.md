# Audit Log Skill

## Purpose

Track important user actions and system changes.

## Use For

- Create actions
- Update actions
- Delete actions
- Login/logout
- Status changes
- Payment actions
- Order actions
- Permission changes
- Settings changes
- Critical admin actions

## Log Data

- User ID
- Action
- Module name
- Model name
- Model ID
- Old values
- New values
- IP address
- User agent
- Description
- Created date

## Workflow

1. Identify action to log.
2. Decide automatic or manual log.
3. Store before and after data if needed.
4. Save user and request context.
5. Keep log readable for admin.
6. Avoid logging sensitive data.

## Backend Checklist

- Audit log migration
- Audit log model
- Audit log service
- Helper or trait if needed
- Manual log support
- Model event log support if needed
- Admin log list API

## Frontend Checklist

- Audit log list page
- Filter by user/module/action/date
- View log details
- Show old and new values clearly

## Important Notes

- Do not log passwords, tokens, API keys, or secrets.
- Use manual logs for important custom actions.
- Use model event logs only where useful.
- Keep audit logging lightweight.
