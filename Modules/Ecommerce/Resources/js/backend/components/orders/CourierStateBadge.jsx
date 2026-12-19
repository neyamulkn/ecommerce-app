const tones = {
    booking: "bg-amber-100 text-amber-800",
    booked: "bg-violet-100 text-violet-700",
    in_transit: "bg-cyan-100 text-cyan-700",
    on_hold: "bg-amber-100 text-amber-800",
    delivered: "bg-emerald-100 text-emerald-700",
    partial: "bg-orange-100 text-orange-700",
    returned: "bg-rose-100 text-rose-700",
};

const labels = {
    booking: "No answer yet",
    booked: "Booked",
    in_transit: "On the way",
    on_hold: "On hold",
    delivered: "Delivered",
    partial: "Partly delivered",
    returned: "Coming back",
};

/** `status` is the courier's own wording. */
export default function CourierStateBadge({ state, status }) {
    return (
        <span
            title={status || undefined}
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[state] || "bg-slate-100 text-slate-700"}`}
        >
            {labels[state] || status}
        </span>
    );
}
