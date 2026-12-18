# Order Skill

## Purpose

Build and maintain ecommerce product orders from checkout through fulfillment, cancellation, returns, and refunds.

Apply only the sections relevant to the requested feature and the project's existing capabilities. Do not introduce order types, services, tables, or integrations solely because they appear in this skill. Inspect and reuse the existing cart, product, inventory, payment, shipping, customer, seller, invoice, and notification patterns before adding code.

Follow `RULES/*` and `SKILLS.md` when their instructions take priority.

## Core Order Flow

1. Validate the cart, customer or guest details, products, variants, quantities, and delivery information.
2. Recheck availability and calculate prices, eligible discounts, tax, shipping, and payable total on the server.
3. Create the order and order items with purchase-time snapshots.
4. Reserve or deduct stock according to the existing inventory policy.
5. Record payment intent or the selected offline payment method when applicable.
6. Record status history and trigger invoice and notification work when applicable.
7. Progress fulfillment, cancellation, return, and refund through permitted transitions.

Keep calculation and checkout logic in reusable Services. Controllers handle requests and responses; React components display server-calculated totals.

## Order Data and Snapshots

Preserve the customer, billing and shipping addresses, currency, price breakdown, applied discounts, shipping choice, tax, and total as order-time data. Preserve product and variant identifiers, name, SKU, quantity, unit price, discounts, tax, and line total on each order item. Store seller and commission snapshots only where those features exist.

Historical order and invoice values must not change when a product, address, offer, or commission rule changes later. Use decimal columns for money and consistent rounding rules. Make monetary adjustments traceable. Follow the existing schema and avoid duplicating data without a business need.

## Pricing and Promotions

- Recalculate all totals on the server; never trust cart totals or discount amounts from the client.
- Resolve promotion eligibility, limits, stacking, coupon usage, and allocation using the project's existing rules.
- Apply seller-specific benefits only to eligible seller items in a multi-seller order.
- Store the applied benefit and its amount as a snapshot so later rule changes do not alter old orders.
- Keep price calculation in one shared path rather than duplicating it across controllers or frontends.

## Inventory and Checkout Consistency

- Recheck current stock, variant stock, and any enabled warehouse or preorder rules at checkout.
- Use transactions and row locking or another atomic mechanism where concurrent orders could oversell.
- Define centrally when stock is reserved, deducted, released, or restored; follow the existing policy.
- Keep stock, coupon usage, order items, and other critical database changes consistent if checkout fails.
- Use a unique checkout reference or idempotency key where retries could create duplicate orders.

## Payment and Order State

Keep order, payment, fulfillment, return, and refund states separate where each has a distinct workflow. Define and validate allowed transitions; do not update the whole order when only one item or seller shipment changes.

Verify payment results on the server and verify all payment webhooks. Make callbacks idempotent so retries cannot duplicate payments, stock changes, coupon usage, or commissions. Log payment transactions and never store raw card data.

Keep database transactions short. Do not hold a database transaction open while waiting for an external payment provider. Dispatch noncritical notifications and jobs only after the critical order transaction commits.

## Multi-Seller Orders (When Enabled)

Keep one customer checkout while representing seller-specific items, fulfillment, shipping, discounts, and earnings using the existing order structure. Define how seller statuses determine the parent status. Snapshot commission rules at order time. A seller may access and change only their own eligible order data; do not expose another seller's financial information.

## Cancellation, Returns, and Refunds (When Enabled)

- Check policy, actor permissions, payment state, and fulfillment state before accepting an action.
- Support only the cancellation or return scope the existing system allows: whole order, seller order, item, or partial quantity.
- Release or restore stock and reverse coupon usage or seller earnings only when the applicable business rule requires it.
- Record reason, actor, amount, affected items, and timeline entry.
- Never refund more than the remaining refundable amount; keep refunds linked to payment transactions.
- Preserve the original order history rather than overwriting it with return or refund details.

## API, Frontend, and Permissions

Use FormRequests, API Resources, consistent API responses, pagination, and backend authorization. Show only role-appropriate data to customer, seller, and admin. Use the existing React service and component patterns for checkout, order lists, order details, status actions, and loading or error states as needed for the task.

## Implementation Checklist

Before finishing an order change, check the relevant cases: successful checkout, invalid or changed prices, insufficient stock, repeated requests or callbacks, disallowed status transitions, unauthorized access, and partial cancellation or refund when supported. Follow `RULES/TESTING_RULES.md` for whether tests should be added.
