import { useCallback } from "react";

import useStoreText from "@frontend/hooks/useStoreText";

import FilterableProductList from "../../components/storefront/FilterableProductList";
import { listParam } from "../../components/storefront/ProductFilterPanel";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";

const loadProducts = (params, config) =>
    ecommerceStorefrontService.list(params, config).then((response) => ({
        products: response.data?.data,
        meta: response.data?.meta,
        filters: response.data?.filters,
    }));

export default function ProductListPage() {
    const t = useStoreText();
    const title = useCallback((params, categoryNames) => {
        const categories = listParam(params, "category");
        if (params.get("search")) return t("Results for “{term}”", { term: params.get("search") });
        if (categories.length === 1) return categoryNames[categories[0]] || t("All products");

        return params.get("on_sale") === "1" ? t("Deals & discounts") : t("All products");
    }, [t]);

    return (
        <div className="min-h-screen bg-slate-50 pb-10 text-slate-900 lg:pb-20">
            <FilterableProductList load={loadProducts} title={title} />
        </div>
    );
}
