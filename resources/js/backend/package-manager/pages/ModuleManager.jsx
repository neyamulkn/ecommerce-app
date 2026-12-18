import { PackageCheck } from "lucide-react";

import { addonManagerService } from "@backend/package-manager/services/addonManagerService";
import { moduleManagerService } from "@backend/package-manager/services/moduleManagerService";

import PackageManagerPanel from "../components/PackageManagerPanel";

export default function ModuleManager() {
    return (
        <div className="space-y-4">
            <PackageManagerPanel
                type="combined"
                title="Modules & Add-ons"
                subtitle="Explore available packages and manage what is installed on your site."
                icon={PackageCheck}
                service={moduleManagerService}
                addonService={addonManagerService}
                reloadPageAfterAction={false}
            />
        </div>
    );
}
