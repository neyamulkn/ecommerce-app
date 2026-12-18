# Frontend Themes and Widgets

Follow `RULES/*` first. Reuse existing components, services, and helpers. Keep changes small.

## Loading Rules

| Content | Behavior |
| --- | --- |
| Text, headings, static cards, layouts | Render immediately. No viewport gate. |
| Optional API lists/cards | Render shell immediately; enable fetching with `useNearViewport`. |
| Essential page/search/form data | Fetch when needed; do not delay just because it uses an API. |
| Heavy maps/video/interactive code | Reuse code splitting; initialize near viewport or on interaction when useful. |
| Images | Visible hero/LCP image eager; offscreen images lazy with dimensions/aspect ratio. |

## API Widget Pattern

Reuse `resources/js/frontend/hooks/useNearViewport.js`:

```jsx
const { ref, enabled } = useNearViewport();

useEffect(() => {
    if (!enabled) return undefined;
    // Existing service call, loading/error handling, and cleanup.
}, [enabled, /* existing filter/limit dependencies */]);

return <section ref={ref}>{/* Heading, loading state, content */}</section>;
```

- Keep the observed element mounted while loading.
- Fetch starts within 1000px of the viewport, using actual position. Any widget may be moved to the top.
- Hook is opt-in. Examples: product grids, featured collections, category carousels.
- Dedicated builder preview and browsers without IntersectionObserver fetch normally.
- Keep loaded data when scrolling away; do not refetch on every scroll.
- Preserve effect dependencies/cleanup. Reuse service cache/deduplication.
- Theme wrappers forward props and reuse module widgets; do not duplicate requests.

## Rendering and Responsive Rules

- Show widgets independently. Do not wait for all widgets or gate whole sections behind scrolling.
- Reuse Suspense/loading components. Match API skeleton columns/dimensions to content; handle empty/error states.
- Honor builder `deviceType` and saved mobile/tablet/desktop settings with existing responsive helpers.
- Use fluid widths, bounded content widths, and `min-width: 0` where needed. Contain marquee/carousel tracks locally.
- Do not hide page-wide overflow to conceal layout bugs or force scrolling when data loads/resizes.
- Keep seeder defaults consistent through shared sources/helpers. Do not overwrite page content for CSS fixes.

## Performance and Checks

- Bound API item counts, paginate growing lists, and avoid excessive payloads without breaking compatibility.
- Eager-load card relations; avoid queries inside item loops. Viewport loading does not fix N+1.
- Normal state changes cause renders. Avoid unstable effect dependencies; memoize only when beneficial.
- No extra timers, queues, duplicate hooks, or cache layers without measured need.
- Build/lint affected source and runtime packages. Follow `RULES/TESTING_RULES.md`.
- Check top/offscreen widgets, loading/ready states, rapid scroll, resize, and builder device settings.
- Check representative widths (320/390/768/1024px) for overflow. Report only measured improvements and devices verified.
