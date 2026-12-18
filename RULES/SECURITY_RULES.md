# Security Rules

## Authentication

- Protect private routes with authentication.
- Never trust client-side authentication.

## Authorization

- Check permissions on every protected action.
- Never rely only on hidden buttons or menus.

## Secrets

- Never expose .env values.
- Never hardcode API keys.
- Never commit credentials.

## File Uploads

- Validate file type.
- Validate file size.
- Store uploads outside executable paths when appropriate.

## Payments

- Never store raw card data.
- Verify all payment webhooks.
- Log payment transactions.
- Verify payment status server-side.

## Rate Limiting

- Apply rate limits to login.
- Apply rate limits to sensitive endpoints.
