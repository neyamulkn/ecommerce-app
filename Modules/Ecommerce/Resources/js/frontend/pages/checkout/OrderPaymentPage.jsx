import { CheckCircle2, Clock3, CreditCard, Loader2, LockKeyhole, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import useDocumentTitle from "@frontend/hooks/useDocumentTitle";
import useStoreText from "@frontend/hooks/useStoreText";

import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { leaveToGateway } from "../../utils/onlinePayment";

const POLL_EVERY = 4000;
const POLL_TIMES = 15;

/** Where a customer lands after the gateway, and pays again when it did not work. The secret link is the key. */
export default function OrderPaymentPage() {
    const t = useStoreText();
    useDocumentTitle(t("Payment"));
    const { token } = useParams();
    const [query, setQuery] = useSearchParams();
    const result = query.get("result");
    const [order, setOrder] = useState(null);
    const [missing, setMissing] = useState(false);
    const [gateway, setGateway] = useState("");
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState("");
    // "Paid" at the gateway, but its answer is not here yet.
    const [waiting, setWaiting] = useState(result === "success");
    const polls = useRef(0);

    useEffect(() => {
        let timer;
        let active = true;
        const load = async () => {
            try {
                const { data } = await ecommerceStorefrontService.orderPayment(token);
                if (!active) return;
                setOrder(data.data);
                setGateway((current) => current || data.data.gateways[0]?.key || "");
                if (result === "success" && data.data.last_payment?.status === "started" && ++polls.current < POLL_TIMES) {
                    timer = setTimeout(load, POLL_EVERY);
                } else {
                    setWaiting(false);
                }
            } catch (requestError) {
                if (!active) return;
                if (requestError.response?.status === 404 || ++polls.current >= POLL_TIMES) {
                    setMissing(true);
                } else {
                    timer = setTimeout(load, POLL_EVERY);
                }
            }
        };
        load();

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [token, result]);

    const pay = async () => {
        setPaying(true);
        setError("");
        try {
            const { data } = await ecommerceStorefrontService.payOrder(token, gateway);
            leaveToGateway(data.data.redirect_url);
        } catch (requestError) {
            setError(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    t("Something went wrong. Please try again.")
            );
            setPaying(false);
            setQuery({}, { replace: true });
        }
    };

    if (missing) {
        return (
            <Card icon={XCircle} color="text-slate-300" title={t("Payment page not found")}>
                <p>{t("Check the link, or open the order from your account.")}</p>
                <Links t={t} />
            </Card>
        );
    }
    if (!order) return <Card icon={Loader2} color="animate-spin text-blue-600" title={t("Loading payment…")} />;

    const number = <p>{t("Order {number}", { number: order.order_number })}</p>;
    const toPay = Number(order.amount_to_pay);
    const last = order.last_payment;

    if (last?.status === "review") {
        return (
            <Card icon={Clock3} color="text-amber-500" title={t("We received your payment")}>
                {number}
                <p>{t("Our team is checking it and will contact you. Please do not pay again.")}</p>
                <Links t={t} order={order} />
            </Card>
        );
    }
    if (order.order_status === "cancelled") {
        return (
            <Card icon={XCircle} color="text-rose-500" title={t("This order was cancelled")}>
                {number}
                <p>{t("Nothing has to be paid. You can order again any time.")}</p>
                <Links t={t} order={order} />
            </Card>
        );
    }
    if (toPay <= 0) {
        const due = Number(order.due_amount);
        const paid = order.payment_status !== "unpaid";

        return (
            <Card icon={CheckCircle2} color="text-emerald-500" title={paid ? t("Thank you for your order") : t("Nothing to pay now")}>
                {number}
                {last?.status === "paid" ? (
                    <p className="font-semibold text-emerald-700">
                        {t("Payment of {amount} received", { amount: formatCurrency(last.amount, order.currency) })}
                    </p>
                ) : null}
                {paid && due > 0 ? (
                    <p>{t("Pay {amount} when your order arrives.", { amount: formatCurrency(due, order.currency) })}</p>
                ) : null}
                <Links t={t} order={order} />
            </Card>
        );
    }
    if (waiting) {
        return (
            <Card icon={Loader2} color="animate-spin text-blue-600" title={t("Confirming your payment…")}>
                {number}
                <p>{t("This takes a few seconds. Please keep this page open.")}</p>
            </Card>
        );
    }

    const failed = result || ["failed", "cancelled"].includes(last?.status);

    return (
        <Card icon={CreditCard} color="text-blue-600" title={order.cod ? t("Pay the advance") : t("Pay for your order")}>
            {number}
            {failed ? (
                <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 font-medium text-amber-900">
                    {result === "success"
                        ? t("The payment is not confirmed yet. If money left your account, wait a few minutes before you pay again.")
                        : result === "cancelled" || last?.status === "cancelled"
                          ? t("You left the payment page. Your order is saved, you can pay now.")
                          : t("The payment did not go through. Your order is saved, try again.")}
                </p>
            ) : null}
            {error ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-medium text-red-700">{error}</p> : null}
            <p className="pt-2 text-4xl font-black text-slate-900">{formatCurrency(toPay, order.currency)}</p>
            {order.cod ? (
                <p>
                    {t("Pay {amount} when your order arrives.", {
                        amount: formatCurrency(Number(order.due_amount) - toPay, order.currency),
                    })}
                </p>
            ) : null}
            {order.gateways.length ? (
                <>
                    <div className="space-y-2 pt-2 text-left">
                        {order.gateways.map((option) => (
                            <label
                                key={option.key}
                                className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${gateway === option.key ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}
                            >
                                <input type="radio" name="gateway" checked={gateway === option.key} onChange={() => setGateway(option.key)} className="size-4 text-blue-600" />
                                <span className="min-w-0 flex-1">
                                    <strong className="block text-slate-900">{option.name}</strong>
                                    <span className="text-sm text-slate-500">{t(option.description)}</span>
                                </span>
                                {option.logo ? <img src={option.logo} alt="" className="h-7 w-auto max-w-20 object-contain" /> : null}
                            </label>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={pay}
                        disabled={paying || !gateway}
                        className="h-12 w-full rounded-xl bg-blue-600 px-6 font-bold text-white hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60"
                    >
                        {paying ? t("Opening the payment page…") : t("Pay {amount}", { amount: formatCurrency(toPay, order.currency) })}
                    </button>
                    <p className="flex items-center justify-center gap-1.5 text-xs">
                        <LockKeyhole size={13} /> {t("You pay on the secure page of the payment company.")}
                    </p>
                </>
            ) : (
                <p className="font-medium">{t("Online payment is not available right now. Please contact us.")}</p>
            )}
        </Card>
    );
}

function Card({ icon: Icon, color, title, children }) {
    return (
        <main className="grid min-h-[80svh] place-items-center bg-slate-50 px-4 py-8">
            <div className="w-full max-w-md space-y-3 rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm leading-6 text-slate-600 shadow-sm sm:p-10">
                <Icon className={`mx-auto ${color}`} size={52} />
                <h1 className="text-2xl font-black text-slate-900">{title}</h1>
                {children}
            </div>
        </main>
    );
}

function Links({ t, order }) {
    const link = "inline-flex h-12 items-center justify-center rounded-xl px-6 font-bold";

    return (
        <div className="flex flex-col gap-3 pt-3 sm:flex-row sm:justify-center">
            {order?.order_id ? (
                <Link to={`/account/orders/${order.order_id}`} className={`${link} bg-blue-600 text-white hover:bg-blue-700`}>
                    {t("View order")}
                </Link>
            ) : null}
            <Link to="/products" className={`${link} border border-slate-200 text-slate-700 hover:bg-slate-50`}>
                {t("Continue shopping")}
            </Link>
        </div>
    );
}
