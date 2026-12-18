import { useEffect, useState } from "react";
import { loadBackendPackages } from "@/package-loader/loadBackendPackages";
import BundleWorkspace from "../../../../Ecommerce/Resources/js/components/bundles/BundleWorkspace";
import SellerMediaPicker from "./SellerMediaPicker";
import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";

export default function SellerBundleWorkspace({ edit = false }) {
    const can = useSellerCan();
    const [ready, setReady] = useState(false);
    useEffect(() => {
        let active = true;
        loadBackendPackages().finally(() => {
            if (active) setReady(true);
        });
        return () => {
            active = false;
        };
    }, []);
    if (!ready) return <p className="p-6 text-sm text-slate-500">Loading bundles...</p>;
    return (
        <BundleWorkspace
            seller
            edit={edit}
            allowCreate={can("seller-products-manage")}
            allowEdit={can("seller-products-manage")}
            MediaPicker={SellerMediaPicker}
            uploadMedia={sellerApi.uploadProductMedia}
        />
    );
}
