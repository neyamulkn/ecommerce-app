import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as ReactRouterDOM from "react-router-dom";

import { runtimePackageRegistry } from "./packageRegistry";

const sharedPackageModules = {
    AuthContext: {},
    BackendTranslationContext: {},
    BuilderContext: {},
    SettingsContext: {},
    ModalFormProvider: {},
    CollapseContext: {},
    realtimeNotificationService: {},
    CustomerAccountActions: {},
};

const processShim = globalThis.process || {};
processShim.env = {
    NODE_ENV: import.meta.env.PROD ? "production" : "development",
    ...(processShim.env || {}),
};
processShim.nextTick ||= (callback, ...argumentsList) => {
    Promise.resolve().then(() => callback(...argumentsList));
};
globalThis.process = processShim;

globalThis.GoFlyPackageHost = Object.freeze({
    React,
    jsxRuntime,
    ReactDOM,
    ReactDOMClient,
    ReactRouterDOM,
    shared: sharedPackageModules,
});

const packageLoads = globalThis.__GOFLY_PACKAGE_LOADS__ || new Map();
globalThis.__GOFLY_PACKAGE_LOADS__ = packageLoads;

// Packages built as ES modules (manifest "format": "es") load their own chunks on demand.
const loadPackageScript = (source, isModule = false) => {
    if (packageLoads.has(source)) {
        return packageLoads.get(source);
    }

    const load = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const timeout = window.setTimeout(() => {
            script.remove();
            reject(new Error(`Runtime package asset timed out: ${source}`));
        }, 20000);

        script.src = source;
        script.async = true;
        if (isModule) script.type = "module";
        script.dataset.goflyPackage = source;
        script.addEventListener(
            "load",
            () => {
                window.clearTimeout(timeout);
                script.dataset.loaded = "true";
                resolve(source);
            },
            { once: true }
        );
        script.addEventListener(
            "error",
            () => {
                window.clearTimeout(timeout);
                script.dataset.failed = "true";
                reject(new Error(`Unable to load runtime package asset: ${source}`));
            },
            { once: true }
        );
        document.head.appendChild(script);
    });

    packageLoads.set(source, load);

    return load;
};

const packageStylesheetLoads = globalThis.__GOFLY_PACKAGE_STYLE_LOADS__ || new Set();
globalThis.__GOFLY_PACKAGE_STYLE_LOADS__ = packageStylesheetLoads;

const loadPackageStylesheet = (source) => {
    if (packageStylesheetLoads.has(source)) return;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = source;
    link.dataset.goflyPackage = source;
    document.head.appendChild(link);
    packageStylesheetLoads.add(source);
};

export async function loadRuntimePackageAssetUrls(urls = {}) {
    if (import.meta.env.DEV) {
        return runtimePackageRegistry.all();
    }

    const scripts = Array.isArray(urls.scripts) ? urls.scripts : [];
    const styles = Array.isArray(urls.styles) ? urls.styles : [];
    const modules = new Set(Array.isArray(urls.modules) ? urls.modules : []);

    styles.forEach(loadPackageStylesheet);

    const results = await Promise.allSettled(
        scripts.map((source) => loadPackageScript(source, modules.has(source)))
    );
    const errors = results
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason);

    for (const error of errors) {
        console.error(error);
    }

    return runtimePackageRegistry.all();
}

export function registerRuntimePackageSharedModules(modules = {}) {
    Object.assign(sharedPackageModules, modules);
}

export async function loadRuntimePackageAssets() {
    if (import.meta.env.DEV) {
        return runtimePackageRegistry.all();
    }

    const scripts = Array.isArray(globalThis.__GOFLY_PACKAGE_SCRIPTS__)
        ? globalThis.__GOFLY_PACKAGE_SCRIPTS__
        : [];
    const modules = new Set(
        Array.isArray(globalThis.__GOFLY_PACKAGE_MODULES__) ? globalThis.__GOFLY_PACKAGE_MODULES__ : []
    );

    const results = await Promise.allSettled(
        scripts.map((source) => loadPackageScript(source, modules.has(source)))
    );
    const errors = results
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason);

    globalThis.__GOFLY_PACKAGE_LOAD_ERRORS__ = errors;

    for (const error of errors) {
        console.error(error);
    }

    return runtimePackageRegistry.all();
}
