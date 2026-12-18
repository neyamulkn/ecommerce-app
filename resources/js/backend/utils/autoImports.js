import { lazy } from "react";

// Auto-import from multiple folders
const modules = import.meta.glob([
  "@backend/pages/**/*.jsx",
  "@backend/components/**/*.jsx"
]);

// Convert to lazy components
const autoImports = {};

for (const path in modules) {
  const name = path.split("/").pop().replace(/\.(jsx|js|tsx|ts)$/, "");
  autoImports[name] = lazy(modules[path]);
}

export default autoImports;
