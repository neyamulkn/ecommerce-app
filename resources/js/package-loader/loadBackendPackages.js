import * as CollapseContext from "@backend/builder/settings/controls/CollapseContext";
import * as AuthContext from "@backend/contexts/AuthContext";
import * as BackendTranslationContext from "@backend/contexts/BackendTranslationContext";
import * as BuilderContext from "@backend/contexts/BuilderContext";
import * as SettingsContext from "@backend/contexts/SettingsContext";
import * as ModalFormProvider from "@backend/modal/ModalFormProvider";
import * as realtimeNotificationService from "@backend/services/realtimeNotificationService";

import { frontendSharedModules } from "./frontendSharedModules";
import {
    loadRuntimePackageAssets,
    registerRuntimePackageSharedModules,
} from "./packageHost";

export async function loadBackendPackages() {
    if (import.meta.env.DEV) {
        const { registerSourcePackages } = await import("./sourcePackageRegistry");
        await registerSourcePackages();
        return;
    }

    registerRuntimePackageSharedModules({
        ...frontendSharedModules,
        AuthContext,
        BackendTranslationContext,
        BuilderContext,
        SettingsContext,
        ModalFormProvider,
        CollapseContext,
        realtimeNotificationService,
    });

    await loadRuntimePackageAssets();
}
