import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { build as viteBuild } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '../../..');
const moduleRoot = path.join(projectRoot, 'Modules');
const themeRoot = path.join(projectRoot, 'resources/js/themes');
const addonRoot = path.join(projectRoot, 'Addons');
const coreOnly = process.argv.includes('--core-only');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const packageDirectories = (root, manifestName) => {
    if (!fs.existsSync(root)) {
        return [];
    }

    return fs.readdirSync(root, { withFileTypes: true })
        .filter((entry) => (
            entry.isDirectory()
            && fs.existsSync(path.join(root, entry.name, manifestName))
        ))
        .map((entry) => path.join(root, entry.name))
        .sort((left, right) => left.localeCompare(right));
};

const addonDirectories = () => {
    const directories = packageDirectories(addonRoot, 'addon.json');

    for (const modulePath of packageDirectories(moduleRoot, 'module.json')) {
        directories.push(
            ...packageDirectories(path.join(modulePath, 'Addons'), 'addon.json'),
        );
    }

    return directories.sort((left, right) => left.localeCompare(right));
};

const assertAsset = (distRoot, relativePath, label) => {
    if (!relativePath) {
        return;
    }

    const normalized = String(relativePath).replace(/\\/g, '/');

    if (
        normalized.startsWith('/')
        || /^[A-Za-z]:\//.test(normalized)
        || normalized.split('/').includes('..')
    ) {
        throw new Error(`${label} contains an invalid asset path [${relativePath}].`);
    }

    if (!fs.existsSync(path.join(distRoot, normalized))) {
        throw new Error(`${label} asset [${relativePath}] was not created.`);
    }
};

const verifyPackageDist = (packagePath, expectedKind, expectedKey, expectedVersion) => {
    const distRoot = path.join(packagePath, 'dist');
    const manifestPath = path.join(distRoot, 'manifest.json');

    if (!fs.existsSync(manifestPath)) {
        throw new Error(`${expectedKind} [${expectedKey}] build manifest was not created.`);
    }

    const manifest = readJson(manifestPath);

    if (
        manifest.schema !== 1
        || manifest.kind !== expectedKind
        || String(manifest.key).toLowerCase() !== String(expectedKey).toLowerCase()
        || String(manifest.version) !== String(expectedVersion)
        || !Array.isArray(manifest.surfaces)
        || manifest.surfaces.some((surface) => (
            !['backend', 'frontend', 'customer-portal', 'builder'].includes(String(surface))
        ))
    ) {
        throw new Error(`${expectedKind} [${expectedKey}] build manifest does not match its package.`);
    }

    const assetGroups = [
        manifest.assets || {},
        manifest.frontendAssets || {},
        ...Object.values(manifest.modules || {}),
    ];

    for (const assets of assetGroups) {
        assertAsset(distRoot, assets.js, `${expectedKind} [${expectedKey}]`);
        assertAsset(distRoot, assets.css, `${expectedKind} [${expectedKey}]`);
    }
};

process.stdout.write('Building core application...\n');
await viteBuild({
    root: projectRoot,
});

const coreManifest = path.join(projectRoot, 'public/build/manifest.json');

if (!fs.existsSync(coreManifest)) {
    throw new Error('Core Vite manifest [public/build/manifest.json] was not created.');
}

if (coreOnly) {
    process.stdout.write('Skipping optional packages for core-only verification...\n');
} else {
    process.stdout.write('Building optional module, theme, and addon packages...\n');
    await import('./build-runtime-packages.mjs');
}

const moduleDirectories = coreOnly ? [] : packageDirectories(moduleRoot, 'module.json');
const themeDirectories = coreOnly ? [] : packageDirectories(themeRoot, 'theme.json');
const addons = coreOnly ? [] : addonDirectories();

for (const modulePath of moduleDirectories) {
    const manifest = readJson(path.join(modulePath, 'module.json'));
    verifyPackageDist(modulePath, 'module', manifest.slug, manifest.version);
}

for (const themePath of themeDirectories) {
    const manifest = readJson(path.join(themePath, 'theme.json'));
    verifyPackageDist(themePath, 'theme', manifest.key, manifest.version);
}

for (const addonPath of addons) {
    const manifest = readJson(path.join(addonPath, 'addon.json'));
    verifyPackageDist(addonPath, 'addon', manifest.slug, manifest.version);
}

process.stdout.write(
    `Build complete: core + ${moduleDirectories.length} modules + ${themeDirectories.length} themes + ${addons.length} addons.\n`,
);
