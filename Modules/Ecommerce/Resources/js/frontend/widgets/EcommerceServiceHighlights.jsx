import { storeIcon } from "@frontend/components/storefront/storeIcons";

import StoreSection from "../components/storefront/StoreSection";

const ACCENTS = ["bg-blue-50 text-blue-600", "bg-indigo-50 text-indigo-600", "bg-emerald-50 text-emerald-600", "bg-rose-50 text-rose-500"];

/** Page-builder section: a row of store promises (icon, title and short text). */
export default function EcommerceServiceHighlights({ data = {} }) {
    const items = Array.isArray(data.items) ? data.items.filter((item) => item?.title) : [];
    if (items.length === 0) return null;

    return (
        <StoreSection className="border-t border-slate-200 bg-white">
            <div className="grid grid-cols-2 gap-3 py-2 sm:gap-6 sm:py-4 lg:grid-cols-4">
                {items.map((item, index) => {
                    const Icon = storeIcon(item.icon);

                    return (
                        <div key={`${item.title}-${index}`} className="flex flex-col gap-2.5 rounded-2xl bg-slate-50 p-3.5 sm:flex-row sm:gap-4 sm:bg-transparent sm:p-0">
                            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 ${ACCENTS[index % ACCENTS.length]}`}><Icon size={20} /></span>
                            <div>
                                <h3 className="text-[13px] font-extrabold leading-snug text-slate-900 sm:text-sm">{item.title}</h3>
                                {item.text ? <p className="mt-1 hidden text-xs leading-5 text-slate-500 sm:block">{item.text}</p> : null}
                            </div>
                        </div>
                    );
                })}
            </div>
        </StoreSection>
    );
}
