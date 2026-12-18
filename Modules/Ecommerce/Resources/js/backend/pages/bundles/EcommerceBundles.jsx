import BundleWorkspace from "../../../components/bundles/BundleWorkspace";
import useCan from "@backend/hooks/useCan";
export default function EcommerceBundles() {
    const can = useCan();
    return (
        <BundleWorkspace
            allowCreate={can("ecommerce-products-create")}
            allowEdit={can("ecommerce-products-edit")}
        />
    );
}
