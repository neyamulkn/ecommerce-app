import { loadFrontendTheme } from "@frontend/theme/themeLoader";

import { frontendSharedModules } from "./frontendSharedModules";
import { loadRuntimePackageAssets, registerRuntimePackageSharedModules } from "./packageHost";

registerRuntimePackageSharedModules(frontendSharedModules);

export async function loadFrontendPackages() {
    if (import.meta.env.DEV) {
        const { registerSourcePackages } = await import("./sourcePackageRegistry");
        await registerSourcePackages();
    } else {
        await loadRuntimePackageAssets();
    }

    await loadFrontendTheme();
}
