# GoFly Analytics Event Guide

`GoogleAnalytics.jsx` loads the standard Google tag asynchronously. GA4 Enhanced
Measurement handles initial and React Router history-based page views automatically.
Keep both `Page loads` and `Page changes based on browser history events` enabled in
the GA4 Web stream. Do not import `events.js` only to track page visits. Import
`events.js` in a feature component only when business-specific analytics is required.

## Available helpers

```jsx
import {
    createAnalyticsItem,
    trackAnalyticsEvent,
    trackSelectItem,
    trackViewItem,
    trackViewItemList,
} from '@frontend/analytics/events';
```

All helpers safely return `false` when Google Analytics is disabled or unavailable.
They never block the application action.

## Recommended event map

| Page or action | Event | Trigger point |
| --- | --- | --- |
| Any public route | `page_view` | Automatic; no feature code required |
| Tour/hotel/visa results | `view_item_list` | After a successful API response is rendered |
| Select a result | `select_item` | On the result link/button click |
| Tour/hotel/visa details | `view_item` | After details load successfully |
| Search form | `search` | When a valid search is submitted |
| Contact form | `generate_lead` | Only after the backend confirms success |
| Registration | `sign_up` | Only after account creation succeeds |
| Login | `login` | Only after authentication succeeds |
| Share action | `share` | When the share action is invoked successfully |
| Checkout entry | `begin_checkout` | When a real checkout session starts |
| Payment method | `add_payment_info` | After valid payment details are accepted |
| Successful booking/payment | `purchase` | Only after the backend confirms payment/booking |
| Successful refund | `refund` | Only after the backend confirms the refund |

## Tour, hotel, or visa list page

Track the list after the request succeeds, not during render.

```jsx
import { trackViewItemList } from '@frontend/analytics/events';

const listAnalytics = {
    category: 'hotel',
    listId: 'hotel_search_results',
    listName: 'Hotel search results',
};

getHotels(searchFilters).then((response) => {
    const hotels = Array.isArray(response?.data) ? response.data : [];
    setHotels(hotels);
    trackViewItemList(hotels, listAnalytics);
});
```

Use stable list identifiers, for example:

```text
tour_search_results
featured_tours
hotel_search_results
featured_hotels
visa_packages
available_hotel_rooms
```

## Select an item from a list

Use the same list metadata used by `view_item_list`.

```jsx
import { trackSelectItem } from '@frontend/analytics/events';

<Link
    to={`/hotels/${hotel.slug}`}
    onClick={() => trackSelectItem(hotel, {
        category: 'hotel',
        listId: 'hotel_search_results',
        listName: 'Hotel search results',
        price: hotel.sale_price || hotel.price,
    })}
>
    View hotel
</Link>
```

## Details page

Track after the entity loads successfully. Do not call the helper directly in the
component render body because re-renders could create duplicate events.

```jsx
import { trackViewItem } from '@frontend/analytics/events';

getTourDetails(id).then((response) => {
    const tour = response?.data || null;
    setTour(tour);

    if (tour) {
        trackViewItem(tour, {
            category: 'tour',
            currency: tour.currency || 'USD',
            price: tour.sale_price || tour.adult_price,
        });
    }
});
```

Visa price may be nested:

```jsx
trackViewItem(visa, {
    category: 'visa',
    currency: visa.currency,
    price: visa.fees?.total,
});
```

## Hotel, tour, flight, or visa search

Track a valid search submission. Never send a traveller name, email, phone number,
passport number, or free-text notes.

```jsx
import { trackAnalyticsEvent } from '@frontend/analytics/events';

const handleSearch = (event) => {
    event.preventDefault();

    trackAnalyticsEvent('search', {
        search_term: destination || 'all destinations',
        travel_product: 'hotel',
    });

    submitSearch();
};
```

## Successful contact form

Default form tracking can record an attempted submit. `generate_lead` should mean
that the backend actually accepted the lead.

```jsx
import { trackAnalyticsEvent } from '@frontend/analytics/events';

const response = await api.post('/contact-form/submit', payload);

if (response.data?.success === true) {
    trackAnalyticsEvent('generate_lead', {
        form_name: 'Contact form',
        form_location: window.location.pathname,
    });
}
```

Do not include submitted field values in the analytics payload.

## Registration and login

Track only after the backend confirms success.

```jsx
trackAnalyticsEvent('sign_up', {
    method: 'email',
});

trackAnalyticsEvent('login', {
    method: 'email',
});
```

Do not send the email address, user name, user ID, access token, or role name.

## Share action

```jsx
trackAnalyticsEvent('share', {
    method: 'web_share',
    content_type: 'tour',
    item_id: String(tour.id),
});
```

## Begin checkout

Create GA4 items from the exact products entering checkout.

```jsx
import {
    createAnalyticsItem,
    trackAnalyticsEvent,
} from '@frontend/analytics/events';

const analyticsItem = createAnalyticsItem(bookingItem, {
    category: 'hotel_room',
    price: bookingItem.total,
});

trackAnalyticsEvent('begin_checkout', {
    currency: booking.currency,
    value: Number(booking.total),
    items: [analyticsItem],
});
```

Do not fire `begin_checkout` for a button that does not create or open a real
checkout flow.

## Payment information accepted

Track after payment input passes validation or after the payment provider creates
the payment method. Never send card, bank, wallet, or transaction secrets.

```jsx
trackAnalyticsEvent('add_payment_info', {
    currency: checkout.currency,
    value: Number(checkout.total),
    payment_type: selectedPaymentMethod,
    items: checkoutItems,
});
```

Use a general value such as `card`, `bank_transfer`, or `mobile_wallet` for
`payment_type`.

## Successful booking or purchase

The backend success response must be the source of truth. `transaction_id` must be
stable and unique so GA4 can identify duplicate purchase events.

```jsx
trackAnalyticsEvent('purchase', {
    transaction_id: booking.reference,
    currency: booking.currency,
    value: Number(booking.total),
    tax: Number(booking.tax || 0),
    coupon: booking.coupon_code || undefined,
    items: bookingItems,
});
```

Do not use a payment token, gateway secret, database primary key containing user
information, or customer details as `transaction_id`.

## Successful refund

```jsx
trackAnalyticsEvent('refund', {
    transaction_id: booking.reference,
    currency: refund.currency,
    value: Number(refund.amount),
    items: refundedItems,
});
```

## Multiple checkout items

```jsx
const checkoutItems = products.map((product, index) => createAnalyticsItem(product, {
    category: product.type,
    index,
    price: product.unit_price,
}));
```

If quantity is required, extend the returned item without changing the original
entity:

```jsx
const item = {
    ...createAnalyticsItem(room, {
        category: 'hotel_room',
        price: room.nightly_rate,
    }),
    quantity: numberOfNights,
};
```

## Duplicate-event rules

- Never call an event helper directly in the JSX render body.
- Prefer the successful API callback or the actual user action handler.
- Do not track both an attempted action and a successful action with the same name.
- A details request repeated because of locale changes may need a `useRef` guard if
  it should count as one view.
- Fire `purchase` and `refund` from one authoritative completion path only.

Example details-view guard:

```jsx
const trackedItemId = useRef(null);

useEffect(() => {
    if (!hotel?.id || trackedItemId.current === hotel.id) return;

    trackedItemId.current = hotel.id;
    trackViewItem(hotel, {
        category: 'hotel',
        price: hotel.sale_price || hotel.price,
    });
}, [hotel]);
```

## Privacy rules

Never send any of the following to Google Analytics:

- Name, email, phone number, address, or free-text message
- Passport, visa-document, national-ID, or traveller information
- Authentication token, password, payment token, or card/bank details
- Sensitive URL query strings

Use internal product IDs, public slugs, general categories, prices, currencies, and
non-sensitive booking references only.

## Verification

1. Open GA4 Realtime or DebugView.
2. Perform exactly one action.
3. Confirm that exactly one expected event appears.
4. Verify event parameters and confirm that no personal data is present.
5. Mark only genuine outcomes such as `generate_lead` or `purchase` as key events.
