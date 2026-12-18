import { useEffect, useState } from "react";

import { loadBackendPackages } from "@/package-loader/loadBackendPackages";
import EcommerceProductForm from "../../../../Ecommerce/Resources/js/backend/pages/products/EcommerceProductForm";

import SellerMediaPicker from "./SellerMediaPicker";
import { sellerApi } from "./sellerApi";

const productService = {
    show: sellerApi.product,
    create: sellerApi.createProduct,
    update: sellerApi.updateProduct,
};

export default function SellerSharedProductForm() {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let active = true;
        loadBackendPackages().finally(() => { if (active) setReady(true); });
        return () => { active = false; };
    }, []);

    if (!ready) return <p className="p-6 text-sm text-slate-500">Loading product form...</p>;

    return (
        <EcommerceProductForm
            service={productService}
            portal="seller"
            listPath="/seller/products"
            loadCategories={sellerApi.productCategories}
            MediaPicker={SellerMediaPicker}
            uploadMedia={sellerApi.uploadProductMedia}
        />
    );
}
