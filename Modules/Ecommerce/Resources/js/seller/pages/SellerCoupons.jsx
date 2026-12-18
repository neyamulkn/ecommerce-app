import { TicketPercent } from "lucide-react";

export default function SellerCoupons() {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-4">
                <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                    <TicketPercent className="size-6" />
                </div>
                <div>
                    <h1 className="text-2xl font-semibold text-slate-950">Coupons</h1>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        Create coupon codes for eligible products and order lines from your store.
                    </p>
                    <p className="mt-4 text-sm font-medium text-slate-500">
                        Seller coupon management will be available in the coupon implementation phase.
                    </p>
                </div>
            </div>
        </section>
    );
}
