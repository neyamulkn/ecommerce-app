import useStoreText from "@frontend/hooks/useStoreText";

/** "Arrives in 1–3 days"; nothing when the store gives no delivery time. */
export default function DeliveryDays({ min, max, className = "" }) {
    const t = useStoreText();
    const last = max ?? min;
    if (last === null || last === undefined) return null;

    const first = min ?? last;
    const text = first < last
        ? t("Arrives in {min}–{max} days", { min: first, max: last })
        : last <= 1 ? t("Arrives within a day") : t("Arrives in {count} days", { count: last });

    return <span className={className}>{text}</span>;
}
