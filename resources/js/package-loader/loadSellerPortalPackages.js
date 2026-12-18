import { loadRuntimePackageAssets } from "./packageHost";

let sellerPortalPackagesPromise;

export async function loadSellerPortalPackages() {
    sellerPortalPackagesPromise ??= import.meta.env.DEV
        ? import("./sourcePackageRegistry").then(({ registerSellerPortalSourcePackages }) =>
              registerSellerPortalSourcePackages()
          )
        : loadRuntimePackageAssets();

    return sellerPortalPackagesPromise;
}
