import { CheckCircle2 } from "lucide-react";

const steps = ["pending", "confirmed", "processing", "ready_to_ship", "shipped", "delivered"];
const labels = {
    pending: "Pending review",
    confirmed: "Confirmed",
    processing: "Processing",
    shipped: "Shipped",
    ready_to_ship: "Ready to ship",
    delivered: "Delivered",
};

export default function OrderProgress({ orderStatus }) {
    if (orderStatus === "cancelled") return null;
    const current =
        ["completed", "partially_returned", "returned"].includes(orderStatus)
            ? "delivered"
            : orderStatus === "partially_shipped"
              ? "shipped"
              : orderStatus;
    const activeStep = steps.indexOf(current);

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-bold text-slate-900">Order progress</h3>
            <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6 sm:gap-2">
                {steps.map((step, index) => (
                    <div key={step} className="relative text-center">
                        <div
                            className={`mx-auto grid h-9 w-9 place-items-center rounded-full ${index <= activeStep ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400"}`}
                        >
                            {index < activeStep ? <CheckCircle2 size={18} /> : index + 1}
                        </div>
                        <p
                            className={`mt-2 text-[11px] font-semibold sm:text-xs ${index <= activeStep ? "text-blue-700" : "text-slate-400"}`}
                        >
                            {labels[step]}
                        </p>
                        {index < steps.length - 1 && (
                            <span
                                className={`absolute left-[calc(50%+22px)] right-[calc(-50%+22px)] top-4 h-0.5 ${index < activeStep ? "bg-blue-600" : "bg-slate-100"}`}
                            />
                        )}
                    </div>
                ))}
            </div>
        </section>
    );
}
