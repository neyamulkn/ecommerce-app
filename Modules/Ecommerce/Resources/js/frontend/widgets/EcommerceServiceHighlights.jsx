import { storeIcon } from "@frontend/components/storefront/storeIcons";

import StoreSection from "../components/storefront/StoreSection";

const ACCENTS = ["bg-blue-50 text-blue-600", "bg-indigo-50 text-indigo-600", "bg-emerald-50 text-emerald-600", "bg-rose-50 text-rose-500"];

/** Page-builder section: a row of store promises (icon, title and short text). */
export default function EcommerceServiceHighlights({ data = {} }) {
    const items = Array.isArray(data.items) ? data.items.filter((item) => item?.title) : [];
    if (items.length === 0) return null;

    return (
        <StoreSection className="border-t border-slate-200 bg-white">
            <div className="grid gap-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item, index) => {
                    const Icon = storeIcon(item.icon);

                    return (
                        <div key={`${item.title}-${index}`} className="flex gap-4">
                            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${ACCENTS[index % ACCENTS.length]}`}><Icon size={22} /></span>
                            <div>
                                <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                                {item.text ? <p className="mt-1 text-xs leading-5 text-slate-500">{item.text}</p> : null}
                            </div>
                        </div>
                    );
                })}
            </div>
        </StoreSection>
    );
}
