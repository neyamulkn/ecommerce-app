# Coupons and future promotions

Coupons live under Ecommerce > Promotions. Offers are independent selling events;
coupons are not children of an Offer. Do not duplicate coupon rules into another
promotion record when introducing automatic promotions.

## Current behavior

- One code per checkout; percentage, fixed amount or scoped free shipping.
- Minimum purchase uses the qualifying selling-price subtotal, excluding shipping.
- Fixed discounts cannot exceed the qualifying subtotal; percentage caps are optional.
- Applies to selects all products, selected products, categories or collections exclusively.
  Switching scope clears the previous selection; a selected scope requires at least one
  record. Product and category exclusions always win. Customer restrictions require login.
  Category selection matches directly assigned categories.
- Custom customer history and saved Ecommerce audience order rules both use completed and
  partially-returned orders. Per-customer limits and first-order rules require login.
- Business currency is captured on coupon creation; existing order snapshots never change.
- Blank limits mean unlimited. Apply previews do not consume usage.
- Order creation locks the coupon and rechecks current usage in the same transaction.
  Completed checkout retries return the existing order without consuming usage again.
- Checkout eligibility loads only targets relevant to the current cart and customer. Dynamic
  collections with equivalent rule sets are evaluated once per calculation.
- Item discounts are allocated in cents and stored on order items. Their line totals
  are net of the allocated discount. Order subtotal is the selling-price subtotal;
  regular-price savings are not counted as coupon discounts.
- Partial cancellation retains the uncancelled units' allocated discount. Returns
  use the net item line total. Full unfulfilled cancellation releases usage once;
  delivered returns do not restore coupon usage.
- Store Credit is a payment after discounts, not a promotion.
- Expired/disabled coupons remain removable from an existing checkout.

## Extension contract

The existing `ecommerce.storefront.products.extensions` event can supply
`offer.id` and `offer.coupon_allowed`. EcommercePriceResolver carries them into
checkout eligibility. Each Offer's coupon setting controls whether its priced
items can receive an otherwise eligible coupon; regular eligible items in the
same cart are unaffected. Coupon forms have no separate Offer-combination
setting. These fields do not implement Offer pricing.

Future seller scopes, platform/seller funding, shipping-group allocation, automatic
benefits, bundles, BOGO and rewards belong in their respective implementations.
Reuse the checkout integration and immutable item allocations, but do not apply
coupon deductions a second time. Cashback is a later credit, not an immediate
checkout discount. Add combination rules per benefit when those benefits exist.

## Endpoints

- Admin CRUD: `/api/v1/admin/ecommerce/coupons`; permissions
  `ecommerce-coupons`, `ecommerce-coupons-create/edit/delete`.
- Small target lookup: `POST /api/v1/admin/ecommerce/coupon-options/search`.
- Large product/customer picker: `POST /api/v1/admin/ecommerce/coupon-targets/search`
  with cursor pagination. The response remains `{ items, meta }` and does not run
  a total-count query.
- Checkout apply/remove: PATCH `/api/v1/ecommerce/checkout/coupon`, with
  `X-Checkout-Token`, body `{ "code": "SAVE10" }`; null removes the coupon.
- Place Order revalidates the persisted code; clients cannot supply a discount amount.

Coupons currently apply to storefront checkout. Admin-created orders keep their
existing permission-controlled manual-discount flow.
