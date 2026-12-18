import { lazy } from "react";

import {
  getRuntimeAddonPackages,
  getRuntimeGlobalThemePackages,
  getRuntimeModulePackages,
  getRuntimeModuleThemePackages,
} from "@/package-loader/packageRegistry";

import CoreBanner from "./Banner";
import CoreImageContent from "./ImageContent";

const backendModules = import.meta.glob("@backend/builder/widgets/*.jsx");
const frontendModules = import.meta.glob("@frontend/widgets/*.jsx");

const sectionMap = {};

const componentNameFromPath = (path) => path.split("/").pop().replace(".jsx", "");

const registerMissing = (modules) => {
  for (const path in modules) {
    const name = componentNameFromPath(path);
    if (!sectionMap[name]) {
      sectionMap[name] = lazy(modules[path]);
    }
  }
};

const registerPreferred = (modules) => {
  for (const path in modules) {
    sectionMap[componentNameFromPath(path)] = lazy(modules[path]);
  }
};

const registerRuntimeSections = (definitions) => {
  definitions.forEach((definition) => {
    // Merge all three instead of `a || b || c`: an empty-but-present backendSections
    // object is truthy and would otherwise mask a non-empty frontendSections/sections,
    // dropping every section a module only defines on the frontend side.
    Object.assign(
      sectionMap,
      definition.sections || {},
      definition.frontendSections || {},
      definition.backendSections || {},
    );
  });
};

registerPreferred(backendModules);
registerRuntimeSections(getRuntimeModulePackages());
registerRuntimeSections(getRuntimeAddonPackages());
registerMissing(frontendModules);
registerRuntimeSections(getRuntimeGlobalThemePackages());
registerRuntimeSections(getRuntimeModuleThemePackages());

if (!sectionMap.Banner) {
  sectionMap.Banner = CoreBanner;
}
sectionMap.ImageContent ||= CoreImageContent;
sectionMap.InteractiveShowcase ||= sectionMap.BusinessHighlights;

export default sectionMap;
