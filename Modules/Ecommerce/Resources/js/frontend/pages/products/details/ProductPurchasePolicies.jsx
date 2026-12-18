import { RotateCcw, ShieldCheck, Truck } from "lucide-react";
import ProductInfoItem from "./ProductInfoItem";
import { titleCase } from "./productDetailsHelpers";

export default function ProductPurchasePolicies({ product, compact, bundle }) {
    const content = <div className={bundle ? "mt-4 grid gap-3" : "mt-7 grid gap-3 sm:grid-cols-3"}>
        <ProductInfoItem icon={Truck} title={product.product_type === "digital" ? "Digital delivery" : "Shipping"} text={product.product_type === "digital" ? "Available after purchase" : product.shipping_time || "Calculated at checkout"} />
        <ProductInfoItem icon={RotateCcw} title="Returns" text={titleCase(product.return_profile || "See policy")} />
        <ProductInfoItem icon={ShieldCheck} title="Warranty" text={titleCase(product.warranty_profile || "None")} />
    </div>;
    return compact ? <details className="mt-4 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Shipping, returns & warranty</summary>{content}</details> : content;
}
