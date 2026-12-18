# Runtime Authority Contract

The customer installer sends activation and heartbeat requests to the central
authority. Production endpoints must use HTTPS. The endpoint URLs, trusted
public key, timeouts, heartbeat interval, and grace policy are vendor-pinned in
`config/runtime.php`; customer environment variables must not override them.

## Activation request

Send a JSON `POST` request to the internally configured activation endpoint:

```json
{
  "access_code": "customer-purchase-code",
  "customer_email": "owner@example.com",
  "domain": "customer.example.com",
  "installation_id": "uuid",
  "app_version": "1.0.0"
}
```

The authority must enforce access-code status, normalized domain, activation
limit, license expiry, and installation status before issuing a certificate.

## Heartbeat request

Send a JSON `POST` request to the internally configured heartbeat endpoint:

```json
{
  "installation_id": "uuid",
  "domain": "customer.example.com",
  "app_version": "1.0.0",
  "certificate": "current-base64url-certificate",
  "signature": "current-base64-signature"
}
```

A successful heartbeat returns a newly signed certificate. An explicitly
revoked, expired, transferred, or otherwise invalid installation must return a
4xx response. Temporary authority failures must return 5xx or 429 so the
customer application can use its offline grace period.

## Successful response

Activation and heartbeat use the same response shape:

```json
{
  "success": true,
  "data": {
    "certificate": "base64url-encoded-json",
    "signature": "base64-encoded-rsa-sha256-signature"
  }
}
```

The decoded certificate JSON must contain:

```json
{
  "activation_id": "portal-reference",
  "installation_id": "same-request-uuid",
  "domain": "customer.example.com",
  "status": "active",
  "issued_at": "2026-09-25T00:00:00Z",
  "valid_until": "2026-10-02T00:00:00Z",
  "license_expires_at": "2027-09-25T00:00:00Z",
  "entitlements": ["core", "hotel", "tour"]
}
```

`valid_until` is the short certificate lease. `license_expires_at` is the hard
commercial expiry and never receives an offline grace period. It may be omitted
for a perpetual license.

Sign the exact base64url certificate string with the portal RSA private key and
SHA-256. Pin the base64-encoded PEM public key in the vendor-controlled runtime
configuration before producing a customer build. Never distribute the private
key.

## Error response

Use a non-2xx response with a safe customer-facing message:

```json
{
  "success": false,
  "message": "This installation is no longer active."
}
```

Use a definitive 4xx response only when the authority has determined that the
installation is invalid. Network errors, rate limits, and server failures are
temporary and must not revoke an otherwise valid cached installation.
