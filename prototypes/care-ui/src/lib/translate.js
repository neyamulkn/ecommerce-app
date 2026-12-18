// Old import path kept working. New code imports exactly like core:
//   import { useTranslate } from '@backend/contexts/BackendTranslationContext';
// (the prototype stand-in lives at src/core/backend/contexts/BackendTranslationContext.jsx). Rules: docs/cross/core-reuse.md.
export { useTranslate, useBackendTranslation } from '@backend/contexts/BackendTranslationContext';
