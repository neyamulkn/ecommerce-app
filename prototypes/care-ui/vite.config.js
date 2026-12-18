import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Standalone prototype: own root, own port, never touches the Laravel Vite build.
// `@` → src/core: files copied unchanged from the core project (resources/js/…) keep their own imports
// (e.g. "@/shared/utils/dateTimeFormat"). Rules: docs/cross/core-reuse.md.
export default defineConfig({
    plugins: [react(), tailwindcss()],
    // `@backend` → src/core/backend: same import lines as core pages (e.g. "@backend/components/table/DataTable") — stand-ins live there
    // dedupe: recharts (core's chart library) resolves from the main project's node_modules — keep ONE React for both
    resolve: { alias: { '@backend': fileURLToPath(new URL('./src/core/backend', import.meta.url)), '@': fileURLToPath(new URL('./src/core', import.meta.url)) }, dedupe: ['react', 'react-dom'] },
    server: { port: 5190 },
    base: './',
});
