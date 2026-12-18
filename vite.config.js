import { defineConfig } from "vite";
import laravel from "laravel-vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
    plugins: [
        laravel({
            input: {
                backend: "resources/js/backend/main.jsx",
                frontendStyles: "resources/js/frontend/assets/styles/app.css",
                storefrontStyles: "resources/js/frontend/assets/styles/storefront.css",
                frontend: "resources/js/frontend/main.jsx",
                builderPreview: "resources/js/frontend/builder-preview/main.jsx",
                // The seller portal needs the Ecommerce module it is built on.
                ...(existsSync(
                    path.resolve(__dirname, "Modules/MultiVendor/Resources/js/seller/main.jsx")
                ) && existsSync(path.resolve(__dirname, "Modules/Ecommerce"))
                    ? { seller: "Modules/MultiVendor/Resources/js/seller/main.jsx" }
                    : {}),
            },
            refresh: true,
        }),

        react(),

        tailwindcss(),
    ],

    resolve: {
        dedupe: ["react", "react-dom", "react-router", "react-router-dom"],
        alias: {
            "@": path.resolve(__dirname, "resources/js"),
            "@backend": path.resolve(__dirname, "resources/js/backend"),
            "@frontend": path.resolve(__dirname, "resources/js/frontend"),
            "@customerPortal": path.resolve(__dirname, "resources/js/customer-portal"),
            "@components": path.resolve(__dirname, "resources/js/components"),
            "@addon": path.resolve(__dirname, "Addons"),
            "@module": path.resolve(__dirname, "Modules"),
        },
    },

    server: {
        // Fail clearly when another Vite process is already using the configured
        // port instead of writing a different URL into public/hot.
        strictPort: true,
        watch: {
            // Runtime package output is production-only. Ignore generated files so
            // an explicit package build cannot trigger unrelated development reloads.
            ignored: [
                "**/public/package-builds/**",
                "**/Modules/*/dist/**",
                "**/Addons/**/dist/**",
                "**/resources/js/themes/*/dist/**",
            ],
        },
    },

    build: {
        chunkSizeWarningLimit: 1000,
        target: "es2020",
        minify: "esbuild",
        reportCompressedSize: false,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes("node_modules")) {
                        return;
                    }

                    const normalizedId = id.replace(/\\/g, "/");

                    if (
                        normalizedId.includes("/node_modules/react-router-dom/") ||
                        normalizedId.includes("/node_modules/react-router/")
                    ) {
                        return "vendor-router";
                    }

                    if (normalizedId.includes("/node_modules/recharts/")) {
                        return "vendor-charts";
                    }

                    if (normalizedId.includes("/node_modules/clsx/")) {
                        return "vendor-utils";
                    }

                    if (
                        normalizedId.includes("/node_modules/@monaco-editor/") ||
                        normalizedId.includes("/node_modules/monaco-editor/")
                    ) {
                        return "vendor-monaco";
                    }

                    if (
                        normalizedId.includes("/node_modules/quill/") ||
                        normalizedId.includes("/node_modules/quill-") ||
                        normalizedId.includes("/node_modules/parchment/") ||
                        normalizedId.includes("/node_modules/quill-delta/")
                    ) {
                        return "vendor-quill";
                    }

                    if (normalizedId.includes("/node_modules/@tiptap/")) {
                        return "vendor-tiptap";
                    }

                    if (normalizedId.includes("/node_modules/vaul/")) {
                        return "vendor-vaul";
                    }

                    if (normalizedId.includes("/node_modules/@radix-ui/")) {
                        const match = normalizedId.match(/\/node_modules\/@radix-ui\/([^/]+)/);
                        return match
                            ? `vendor-radix-${match[1].replace(/^react-/, "")}`
                            : "vendor-radix";
                    }

                    if (normalizedId.includes("/node_modules/radix-ui/")) {
                        return "vendor-radix-core";
                    }

                    // lucide-react is left to Rollup on purpose: one shared icon file would make the storefront
                    // download every admin icon too. Each page now gets only the icons it uses.

                    if (normalizedId.includes("/node_modules/@tabler/icons-react/")) {
                        return "vendor-tabler-icons";
                    }

                    if (normalizedId.includes("/node_modules/axios/")) {
                        return "vendor-http";
                    }

                    if (normalizedId.includes("/node_modules/date-fns/")) {
                        return "vendor-date";
                    }

                    if (
                        normalizedId.includes("/node_modules/@dnd-kit/") ||
                        normalizedId.includes("/node_modules/react-nestable/")
                    ) {
                        return "vendor-dnd";
                    }

                    if (normalizedId.includes("/node_modules/@tanstack/react-table/")) {
                        return "vendor-table";
                    }

                    if (normalizedId.includes("/node_modules/framer-motion/")) {
                        return "vendor-motion";
                    }

                    if (
                        normalizedId.includes("/node_modules/react-toastify/") ||
                        normalizedId.includes("/node_modules/sonner/")
                    ) {
                        return "vendor-toast";
                    }

                    if (
                        normalizedId.includes("/node_modules/react/") ||
                        normalizedId.includes("/node_modules/react-dom/") ||
                        normalizedId.includes("/node_modules/scheduler/")
                    ) {
                        return "vendor-react";
                    }
                },
            },
        },
    },
});
