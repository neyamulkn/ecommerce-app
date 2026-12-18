// Care Desk rules now live in the shared care engine (src/lib/careEngine.js) — one engine for every portal,
// `mode` decides what each portal may show. The pharmacy keeps importing from here.
export * from '../../../lib/careEngine';
