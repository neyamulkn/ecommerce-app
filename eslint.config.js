import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import importPlugin from "eslint-plugin-import";
import reactPlugin from "eslint-plugin-react";
import reactHooksPlugin from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
    {
        ignores: [
            "node_modules/**",
            "vendor/**",
            "public/build/**",
            "storage/**",
            "bootstrap/cache/**",
            "public/hot",
        ],
    },
    js.configs.recommended,
    {
        files: ["resources/js/**/*.{js,jsx}"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.browser,
                ...globals.node,
            },
            parserOptions: {
                ecmaFeatures: {
                    jsx: true,
                },
            },
        },
        plugins: {
            react: reactPlugin,
            "react-hooks": reactHooksPlugin,
            import: importPlugin,
        },
        settings: {
            react: {
                version: "detect",
            },
            "import/resolver": {
                alias: {
                    map: [
                        ["@", "./resources/js"],
                        ["@backend", "./resources/js/backend"],
                        ["@frontend", "./resources/js/frontend"],
                        ["@customerPortal", "./resources/js/customer-portal"],
                        ["@components", "./resources/js/components"],
                        ["@module", "./Modules"],
                        ["@addon", "./Addons"],
                    ],
                    extensions: [".js", ".jsx"],
                },
            },
        },
        rules: {
            "no-console": ["warn", { allow: ["warn", "error"] }],
            "no-undef": "error",
            "no-unused-vars": [
                "warn",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                },
            ],
            "react/react-in-jsx-scope": "off",
            "react/jsx-no-undef": "error",
            "react/jsx-uses-react": "off",
            "react/jsx-uses-vars": "error",
            "react/prop-types": "off",
            "react-hooks/rules-of-hooks": "error",
            "react-hooks/exhaustive-deps": "warn",
            "import/no-unresolved": "error",
            "import/order": [
                "warn",
                {
                    groups: [
                        "builtin",
                        "external",
                        "internal",
                        ["parent", "sibling", "index"],
                        "object",
                        "type",
                    ],
                    pathGroups: [
                        {
                            pattern: "@/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@backend/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@frontend/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@customerPortal/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@components/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@module/**",
                            group: "internal",
                            position: "before",
                        },
                        {
                            pattern: "@addon/**",
                            group: "internal",
                            position: "before",
                        },
                    ],
                    pathGroupsExcludedImportTypes: ["builtin"],
                    alphabetize: {
                        order: "asc",
                        caseInsensitive: true,
                    },
                    "newlines-between": "always",
                },
            ],
        },
    },
    eslintConfigPrettier,
];
