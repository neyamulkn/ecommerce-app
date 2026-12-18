import { Boxes, ChevronDown } from "lucide-react";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { titleCase } from "./detailHelpers";

export default function InventoryHistory({ movements = [] }) {
    if (!movements.length) return null;

    return (
        <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 md:p-5">
                <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Boxes className="size-5" /></span>
                    <div><h2 className="font-bold text-slate-900">Inventory history</h2><p className="text-xs text-slate-500">Automatic stock changes for this order</p></div>
                </div>
                <ChevronDown className="size-5 text-slate-400 transition group-open:rotate-180" />
            </summary>
            <div className="overflow-x-auto border-t border-slate-200">
                <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Change</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">When</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {movements.map((movement) => (
                            <tr key={movement.id}>
                                <td className="px-4 py-3"><p className="font-semibold text-slate-900">{movement.product_name}</p><p className="text-xs text-slate-500">{movement.sku || "No SKU"}</p></td>
                                <td className="px-4 py-3 text-slate-600">{titleCase(movement.movement_type)}</td>
                                <td className={`px-4 py-3 font-bold ${Number(movement.quantity_change) > 0 ? "text-emerald-600" : "text-rose-600"}`}>{Number(movement.quantity_change) > 0 ? "+" : ""}{movement.quantity_change}</td>
                                <td className="px-4 py-3 text-slate-600">{movement.stock_before} → {movement.stock_after}</td>
                                <td className="px-4 py-3 text-slate-500"><p>{formatDateTime(movement.created_at)}</p><p className="text-xs">{movement.created_by || "Automated"}</p></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}
