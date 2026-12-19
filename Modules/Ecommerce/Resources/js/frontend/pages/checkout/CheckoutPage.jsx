import {
    ArrowLeft,
    CheckCircle2,
    CreditCard,
    LockKeyhole,
    PackageCheck,
    Truck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import useDocumentTitle from "@frontend/hooks/useDocumentTitle";
import useStoreText from "@frontend/hooks/useStoreText";

import { formatVariant } from "../../../formatVariant";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { productImageUrl } from "../../utils/storefrontProduct";
import BundleItemSummary from "../../../components/bundles/BundleItemSummary";
import { responsiveImageProps } from "@/shared/responsiveImage";
import { codReasonText, isUsableMethod } from "../../utils/cashOnDelivery";
import { leaveToGateway } from "../../utils/onlinePayment";
import DeliveryAreaPicker from "../../components/delivery/DeliveryAreaPicker";
import DeliveryDays from "../../components/delivery/DeliveryDays";
import useDeliveryArea, { rememberDeliveryArea } from "../../hooks/useDeliveryArea";

const emptyForm = {
    contact: { name: "", email: "", phone: "" },
    shipping_address: { address: "", city: "", state: "", postal_code: "", country: "" },
    billing_same_as_shipping: true,
    apply_store_credit: false,
    payment_method: "",
    payment_reference: "",
    payment_note: "",
    payment_proof: null,
    customer_note: "",
};

const errorMessage = (error) =>
    Object.values(error?.response?.data?.errors || {})?.[0]?.[0] ||
    error?.response?.data?.message ||
    "Unable to complete checkout. Please try again.";

export default function CheckoutPage() {
    const t = useStoreText();
    const navigate = useNavigate();
    useDocumentTitle(t("Checkout"));
    const [checkout, setCheckout] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [couponCode, setCouponCode] = useState("");
    const [couponError, setCouponError] = useState("");
    const [couponBusy, setCouponBusy] = useState(false);
    const paymentRefreshId = useRef(0);
    const [areaBusy, setAreaBusy] = useState(false);
    const { countries, defaultCountryId, areaId: rememberedAreaId, loaded: areasLoaded } = useDeliveryArea();
    const triedRememberedArea = useRef(false);

    const selectPaymentMethod = async (method) => {
        const refreshId = ++paymentRefreshId.current;
        setForm((current) => ({
            ...current,
            payment_method: method,
            payment_reference: "",
            payment_note: "",
            payment_proof: null,
        }));
        try {
            const { data } = await ecommerceStorefrontService.checkout({
                payment_method: method || undefined,
            });
            if (refreshId === paymentRefreshId.current) {
                setCheckout(data.data.session);
            }
        } catch (requestError) {
            if (refreshId === paymentRefreshId.current) {
                setError(errorMessage(requestError));
            }
        }
    };

    const chooseArea = async (id) => {
        const refreshId = ++paymentRefreshId.current;
        setAddress("location_id", id);
        rememberDeliveryArea(id);
        if (!id) {
            setCheckout((current) => ({ ...current, delivery: { ...current.delivery, status: "needs_area", parcels: [] } }));
            return;
        }
        setAreaBusy(true);
        try {
            const { data } = await ecommerceStorefrontService.chooseDeliveryArea({
                location_id: id,
                payment_method: form.payment_method || null,
            });
            if (refreshId === paymentRefreshId.current) setCheckout(data.data.session);
        } catch (requestError) {
            if (refreshId === paymentRefreshId.current) setError(errorMessage(requestError));
        } finally {
            setAreaBusy(false);
        }
    };

    // The area picked on the product page or in the cart carries over, unless this checkout already has one.
    useEffect(() => {
        if (!checkout || !areasLoaded || triedRememberedArea.current) return;
        triedRememberedArea.current = true;
        if (checkout.delivery?.enabled && checkout.requires_shipping && !checkout.delivery.area_id && rememberedAreaId) {
            chooseArea(rememberedAreaId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [checkout, areasLoaded]);

    // Cash on delivery can stop being possible (another area, a bigger total): move to a method that still works.
    useEffect(() => {
        const selected = checkout?.payment_methods.find((method) => method.key === form.payment_method);
        if (selected && !isUsableMethod(selected)) {
            selectPaymentMethod(checkout.payment_methods.find(isUsableMethod)?.key || "");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [checkout, form.payment_method]);

    const applyCoupon = async (code) => {
        setCouponBusy(true);
        setCouponError("");
        try {
            const { data } = await ecommerceStorefrontService.applyCoupon({
                code,
                payment_method: form.payment_method || null,
            });
            setCheckout(data.data.session);
            setCouponCode("");
        } catch (requestError) {
            setCouponError(errorMessage(requestError));
        } finally {
            setCouponBusy(false);
        }
    };

    useEffect(() => {
        ecommerceStorefrontService
            .checkout()
            .then(async ({ data }) => {
                let session = data.data.session;
                const defaultPaymentMethod = session.payment_methods.find(isUsableMethod)?.key || "";
                if (defaultPaymentMethod) {
                    const refreshed = await ecommerceStorefrontService.checkout({
                        payment_method: defaultPaymentMethod,
                    });
                    session = refreshed.data.data.session;
                }
                setCheckout(session);
                setForm((current) => ({
                    ...current,
                    contact: { ...current.contact, ...(session.contact || {}) },
                    // Returning buyers start with their last delivery address; anything already typed is kept.
                    shipping_address: current.shipping_address.address
                        ? current.shipping_address
                        : {
                            ...current.shipping_address,
                            ...(session.saved_address || {}),
                            country: session.saved_address?.country || current.shipping_address.country || session.default_country || "",
                            location_id: session.delivery?.area_id || null,
                        },
                    payment_method: defaultPaymentMethod,
                }));
            })
            .catch((requestError) =>
                setError(
                    requestError?.response?.status === 404
                        ? "Your checkout has expired or has already been completed."
                        : errorMessage(requestError)
                )
            )
            .finally(() => setLoading(false));
    }, []);

    const setContact = (key, value) =>
        setForm((current) => ({ ...current, contact: { ...current.contact, [key]: value } }));
    const setAddress = (key, value) =>
        setForm((current) => ({
            ...current,
            shipping_address: { ...current.shipping_address, [key]: value },
        }));

    const fullTotal = Number(checkout?.grand_total || 0);
    const codFee = Number(checkout?.payment_fee || 0);
    const storeCredit = form.apply_store_credit ? Number(checkout?.store_credit?.balance || 0) : 0;
    // Nothing is collected at the door when Store Credit pays for everything, so that charge goes away.
    const paidWithCredit = storeCredit > 0 && storeCredit >= Number((fullTotal - codFee).toFixed(2));
    const paymentFee = paidWithCredit ? 0 : codFee;
    const grandTotal = Number((fullTotal - codFee + paymentFee).toFixed(2));
    const storeCreditApplied = Math.min(storeCredit, grandTotal);

    const placeOrder = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setError("");
        let leaving = false;
        try {
            const response = await ecommerceStorefrontService.placeOrder({
                ...form,
                expected_grand_total: grandTotal,
            });
            ecommerceStorefrontService.clearCheckout();
            const payment = response.data.data.payment;
            if (payment?.redirect_url) {
                leaving = true;
                // The Back button of the gateway's page then leads to the payment page, not to a finished checkout.
                window.history.replaceState(window.history.state, "", payment.path);
                leaveToGateway(payment.redirect_url);
                return;
            }
            if (payment) {
                window.dispatchEvent(new CustomEvent("ecommerce:cart-updated"));
                navigate(payment.path, { replace: true });
                return;
            }
            setOrder(response.data.data.order);
            // The bought items have left the cart: refresh the header badge and show the thank-you from the top.
            window.dispatchEvent(new CustomEvent("ecommerce:cart-updated"));
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (requestError) {
            setError(errorMessage(requestError));
            if (
                requestError?.response?.data?.errors?.items ||
                requestError?.response?.data?.errors?.pricing ||
                requestError?.response?.data?.errors?.payment_method ||
                requestError?.response?.data?.errors?.["shipping_address.location_id"]
            ) {
                try {
                    const { data } = await ecommerceStorefrontService.checkout({
                        payment_method: form.payment_method || undefined,
                    });
                    setCheckout(data.data.session);
                } catch {
                    // Keep the original checkout error visible if refresh is unavailable.
                }
            }
            window.scrollTo({ top: 0, behavior: "smooth" });
        } finally {
            if (!leaving) setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <main className="min-h-screen animate-pulse bg-slate-50 px-4 pb-20 pt-6">
                <div className="mx-auto h-[32rem] max-w-6xl rounded-3xl bg-white" />
            </main>
        );
    }

    if (order) {
        return (
            <main className="grid min-h-[80svh] place-items-center bg-slate-50 px-4 py-10">
                <div className="w-full max-w-xl rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-12">
                    <CheckCircle2 className="mx-auto text-emerald-500" size={60} />
                    <p className="mt-5 text-sm font-bold uppercase tracking-widest text-emerald-600">
                        Order received
                    </p>
                    <h1 className="mt-2 text-3xl font-black">Thank you for your order</h1>
                    <p className="mt-3 text-slate-600">
                        Your order number is{" "}
                        <strong className="text-slate-900">{order.order_number}</strong>.
                    </p>
                    <p className="mt-2 text-sm text-slate-500">
                        {order.payment_submission?.status === "pending_review"
                            ? "Your payment details were submitted for verification."
                            : "We will review your order and update its status after confirmation."}
                    </p>
                    <div className="mt-6 rounded-2xl bg-slate-50 p-5 text-left">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Total</span>
                            <strong>{formatCurrency(order.grand_total, order.currency)}</strong>
                        </div>
                        <div className="mt-2 flex justify-between">
                            <span className="text-slate-500">Order status</span>
                            <strong className="capitalize">
                                {String(order.order_status).replaceAll("_", " ")}
                            </strong>
                        </div>
                    </div>
                    <div className="mt-7 flex flex-wrap justify-center gap-3">
                        {order.customer_id ? (
                            <Link
                                to={`/account/orders/${order.id}`}
                                className="inline-flex rounded-xl bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700"
                            >
                                View order
                            </Link>
                        ) : null}
                        <Link
                            to="/products"
                            className="inline-flex rounded-xl border border-slate-200 px-6 py-3 font-bold text-slate-700 hover:bg-slate-50"
                        >
                            Continue shopping
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    if (!checkout) {
        return (
            <main className="grid min-h-[70svh] place-items-center bg-slate-50 px-4 py-16 text-center">
                <div>
                    <PackageCheck className="mx-auto text-slate-300" size={54} />
                    <h1 className="mt-4 text-2xl font-black">Checkout is not available</h1>
                    <p className="mt-2 text-slate-500">{error}</p>
                    <Link
                        to="/cart"
                        className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white"
                    >
                        Return to cart
                    </Link>
                </div>
            </main>
        );
    }

    const guestBlocked = !checkout.customer_id && !checkout.guest_checkout_allowed;
    const showGuestAccountOptions =
        !checkout.customer_id &&
        (guestBlocked ||
            checkout.login_during_checkout_allowed ||
            checkout.account_creation_allowed);
    const selectedPaymentMethod = checkout.payment_methods.find(
        (method) => method.key === form.payment_method
    );
    const usesAreas = Boolean(checkout.delivery?.enabled) && countries.length > 0;
    const needsArea = usesAreas && checkout.delivery.status === "needs_area";
    const parcels = checkout.delivery?.parcels || [];
    const remainingTotal = Math.max(0, grandTotal - storeCreditApplied);
    const codAdvance = Math.min(Number(selectedPaymentMethod?.cod?.advance || 0), remainingTotal);
    const onlineMethods = checkout.payment_methods.filter((method) => method.online && !method.cod);
    const payNow = !selectedPaymentMethod?.online ? 0 : codAdvance > 0 ? codAdvance : selectedPaymentMethod.cod ? 0 : remainingTotal;

    return (
        <main className="min-h-screen bg-slate-50 pb-32 text-slate-900 lg:pb-20">
            {/* scroll margins: a field the browser jumps to ("Please fill out this field") stays clear of the sticky header and order bar. */}
            <form onSubmit={placeOrder} className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8 [&_:is(input,select,textarea)]:scroll-mb-32 [&_:is(input,select,textarea)]:scroll-mt-40">
                <Link
                    to={checkout.source === "cart" ? "/cart" : "/products"}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600"
                >
                    <ArrowLeft size={17} /> {t("Back")}
                </Link>
                <div className="mt-3 sm:mt-5">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-blue-600 sm:text-sm">
                        <LockKeyhole size={13} /> {t("Secure checkout")}
                    </p>
                    <h1 className="mt-1 text-2xl font-black sm:text-4xl">{t("Complete your order")}</h1>
                </div>

                {error && (
                    <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                        {error}
                    </div>
                )}
                {showGuestAccountOptions && (
                    <div
                        className={`mt-5 flex flex-col gap-3 rounded-xl border px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between ${guestBlocked ? "border-amber-200 bg-amber-50 text-amber-950" : "border-blue-200 bg-blue-50 text-blue-950"}`}
                    >
                        <div>
                            <p className="font-bold">
                                {guestBlocked
                                    ? "Sign in to complete this order"
                                    : "Already have a customer account?"}
                            </p>
                            <p className="mt-1 text-xs opacity-75">
                                Your current cart will be kept after you sign in or create an
                                account.
                            </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                            {(guestBlocked || checkout.login_during_checkout_allowed) && (
                                <Link
                                    to="/login?from=%2Fcheckout"
                                    className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 font-bold text-white hover:bg-slate-800"
                                >
                                    Sign in
                                </Link>
                            )}
                            {checkout.account_creation_allowed && (
                                <Link
                                    to="/register?from=%2Fcheckout"
                                    className="inline-flex h-9 items-center justify-center rounded-lg border border-current/20 bg-white px-4 font-bold hover:bg-white/70"
                                >
                                    Create account
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                <div className="mt-5 grid gap-4 sm:mt-8 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_390px]">
                    <div className="space-y-4 sm:space-y-6">
                        <Section number="1" title={t("Contact information")}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field
                                    label={t("Full name")}
                                    autoComplete="name"
                                    required
                                    value={form.contact.name}
                                    onChange={(value) => setContact("name", value)}
                                    className="sm:col-span-2"
                                />
                                <Field
                                    label={t("Email")}
                                    type="email"
                                    autoComplete="email"
                                    value={form.contact.email}
                                    onChange={(value) => setContact("email", value)}
                                />
                                <Field
                                    label={t("Phone")}
                                    type="tel"
                                    autoComplete="tel"
                                    value={form.contact.phone}
                                    onChange={(value) => setContact("phone", value)}
                                />
                            </div>
                            <p className="mt-3 text-xs text-slate-500">
                                {t("Enter an email or phone number so we can contact you about the order.")}
                            </p>
                        </Section>

                        {checkout.requires_shipping && (
                            <Section number="2" title={t("Delivery address")} icon={<Truck size={20} />}>
                                {usesAreas ? (
                                    <div className="mb-4">
                                        <DeliveryAreaPicker required countries={countries} defaultCountryId={defaultCountryId}
                                            value={form.shipping_address.location_id} onChange={chooseArea} disabled={submitting} />
                                        {!needsArea ? (
                                            <p className="mt-2 text-sm font-medium text-slate-600">
                                                <DeliveryDays min={checkout.delivery.min_days} max={checkout.delivery.max_days} />
                                            </p>
                                        ) : null}
                                    </div>
                                ) : null}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field
                                        label={t("Street address")}
                                        autoComplete="street-address"
                                        required
                                        value={form.shipping_address.address}
                                        onChange={(value) => setAddress("address", value)}
                                        className="sm:col-span-2"
                                    />
                                    <Field
                                        label={usesAreas ? t("Town / City") : t("City")}
                                        autoComplete="address-level2"
                                        value={form.shipping_address.city}
                                        onChange={(value) => setAddress("city", value)}
                                    />
                                    {usesAreas ? null : (
                                        <Field
                                            label={t("State / Region")}
                                            autoComplete="address-level1"
                                            value={form.shipping_address.state}
                                            onChange={(value) => setAddress("state", value)}
                                        />
                                    )}
                                    <Field
                                        label={t("Postal code")}
                                        autoComplete="postal-code"
                                        value={form.shipping_address.postal_code}
                                        onChange={(value) => setAddress("postal_code", value)}
                                    />
                                    {usesAreas ? null : (
                                        <Field
                                            label={t("Country")}
                                            autoComplete="country-name"
                                            value={form.shipping_address.country}
                                            onChange={(value) => setAddress("country", value)}
                                        />
                                    )}
                                </div>
                            </Section>
                        )}

                        <Section
                            number={checkout.requires_shipping ? "3" : "2"}
                            title={t("Payment method")}
                            icon={<CreditCard size={20} />}
                        >
                            <div className="space-y-3">
                                {checkout.store_credit?.enabled &&
                                Number(checkout.store_credit.balance) > 0 ? (
                                    <label
                                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${form.apply_store_credit ? "border-indigo-500 bg-indigo-50" : "border-slate-200"}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={form.apply_store_credit}
                                            onChange={(event) =>
                                                setForm((current) => ({
                                                    ...current,
                                                    apply_store_credit: event.target.checked,
                                                }))
                                            }
                                            className="mt-1 h-4 w-4 rounded text-indigo-600"
                                        />
                                        <span className="flex-1">
                                            <strong className="block">Apply Store Credit</strong>
                                            <span className="mt-1 block text-sm text-slate-500">
                                                Available:{" "}
                                                {formatCurrency(
                                                    checkout.store_credit.balance,
                                                    checkout.currency
                                                )}
                                            </span>
                                        </span>
                                        {form.apply_store_credit ? (
                                            <strong className="text-indigo-700">
                                                -
                                                {formatCurrency(
                                                    storeCreditApplied,
                                                    checkout.currency
                                                )}
                                            </strong>
                                        ) : null}
                                    </label>
                                ) : null}
                                {remainingTotal <= 0 ? (
                                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
                                        Your order is fully covered by Store Credit. No additional
                                        payment method is required.
                                    </div>
                                ) : null}
                                {remainingTotal > 0 ? (
                                    <>
                                        {checkout.payment_methods.length === 0 ? (
                                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                                                No payment method is available right now. Please
                                                contact us before placing your order.
                                            </div>
                                        ) : null}
                                        {checkout.payment_methods.map((method) => {
                                            const usable = isUsableMethod(method);
                                            const note = !usable
                                                ? codReasonText(t, method.cod.reason, checkout.currency)
                                                : method.online && !method.cod
                                                    ? t(method.online.description)
                                                : method.type === "cash"
                                                    ? t("Pay when your order arrives.")
                                                    : t("Payment instructions are provided after ordering.");
                                            return (
                                                <label
                                                    key={method.key}
                                                    className={`flex gap-3 rounded-2xl border p-4 ${usable ? "cursor-pointer" : "cursor-not-allowed bg-slate-50"} ${form.payment_method === method.key ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="payment_method"
                                                        disabled={!usable}
                                                        checked={form.payment_method === method.key}
                                                        onChange={() =>
                                                            selectPaymentMethod(method.key)
                                                        }
                                                        className="mt-1 h-4 w-4 text-blue-600"
                                                    />
                                                    <span className="min-w-0 flex-1">
                                                        <strong className={`block ${usable ? "" : "text-slate-500"}`}>
                                                            {method.type === "cash"
                                                                ? t("Cash on delivery")
                                                                : method.online && onlineMethods.length === 1
                                                                    ? t("Pay online")
                                                                    : method.name}
                                                        </strong>
                                                        <span className="mt-1 block text-sm text-slate-500">
                                                            {note}
                                                        </span>
                                                    </span>
                                                    {method.online && method.logo ? (
                                                        <img src={method.logo} alt="" className="h-7 w-auto max-w-20 shrink-0 object-contain" />
                                                    ) : null}
                                                    {method.cod?.fee > 0 ? (
                                                        <span className="shrink-0 text-sm font-semibold text-slate-700">
                                                            +{formatCurrency(method.cod.fee, checkout.currency)}
                                                        </span>
                                                    ) : null}
                                                </label>
                                            );
                                        })}
                                        {payNow > 0 ? (
                                            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-sm text-slate-700">
                                                {codAdvance > 0 ? (
                                                    <p className="mb-1 font-semibold text-slate-800">
                                                        {t("Pay {advance} now and {rest} when your order arrives.", {
                                                            advance: formatCurrency(codAdvance, checkout.currency),
                                                            rest: formatCurrency(remainingTotal - codAdvance, checkout.currency),
                                                        })}
                                                    </p>
                                                ) : null}
                                                <p>{t("After you place the order, the secure page of the payment company opens.")}</p>
                                                {selectedPaymentMethod.online.test_mode ? (
                                                    <p className="mt-1 font-semibold text-amber-700">{t("Test mode: no real money is taken.")}</p>
                                                ) : null}
                                            </div>
                                        ) : null}
                                        {selectedPaymentMethod && !payNow &&
                                            (selectedPaymentMethod.instructions ||
                                                selectedPaymentMethod.requires_reference ||
                                                selectedPaymentMethod.allows_proof) && (
                                                <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 sm:p-5">
                                                    {codAdvance > 0 ? (
                                                        <p className="mb-4 text-sm font-semibold text-slate-800">
                                                            {t("Pay {advance} now and {rest} when your order arrives.", {
                                                                advance: formatCurrency(codAdvance, checkout.currency),
                                                                rest: formatCurrency(remainingTotal - codAdvance, checkout.currency),
                                                            })}
                                                        </p>
                                                    ) : null}
                                                    {selectedPaymentMethod.instructions && (
                                                        <div className="mb-4 whitespace-pre-line rounded-xl bg-white p-4 text-sm leading-6 text-slate-700">
                                                            {selectedPaymentMethod.instructions}
                                                        </div>
                                                    )}
                                                    <div className="grid gap-4 sm:grid-cols-2">
                                                        <Field
                                                            label="Transaction / reference number"
                                                            required={
                                                                selectedPaymentMethod.requires_reference
                                                            }
                                                            value={form.payment_reference}
                                                            onChange={(value) =>
                                                                setForm((current) => ({
                                                                    ...current,
                                                                    payment_reference: value,
                                                                }))
                                                            }
                                                        />
                                                        {selectedPaymentMethod.allows_proof && (
                                                            <label className="block">
                                                                <span className="text-sm font-bold text-slate-800">
                                                                    Payment proof{" "}
                                                                    <span className="font-normal text-slate-400">
                                                                        (optional)
                                                                    </span>
                                                                </span>
                                                                <input
                                                                    type="file"
                                                                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                                                                    onChange={(event) =>
                                                                        setForm((current) => ({
                                                                            ...current,
                                                                            payment_proof:
                                                                                event.target
                                                                                    .files?.[0] ||
                                                                                null,
                                                                        }))
                                                                    }
                                                                    className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-semibold file:text-blue-700"
                                                                />
                                                                <span className="mt-1 block text-xs text-slate-500">
                                                                    JPG, PNG, WebP or PDF up to 5
                                                                    MB.
                                                                </span>
                                                            </label>
                                                        )}
                                                    </div>
                                                    <label className="mt-4 block">
                                                        <span className="text-sm font-bold text-slate-800">
                                                            Payment note{" "}
                                                            <span className="font-normal text-slate-400">
                                                                (optional)
                                                            </span>
                                                        </span>
                                                        <textarea
                                                            rows="2"
                                                            value={form.payment_note}
                                                            onChange={(event) =>
                                                                setForm((current) => ({
                                                                    ...current,
                                                                    payment_note:
                                                                        event.target.value,
                                                                }))
                                                            }
                                                            placeholder="Any information that helps us verify the payment"
                                                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500"
                                                        />
                                                    </label>
                                                    <p className="mt-3 text-xs leading-5 text-slate-500">
                                                        Your payment will remain pending until an
                                                        admin verifies it.
                                                    </p>
                                                </div>
                                            )}
                                    </>
                                ) : null}
                            </div>
                        </Section>

                        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                            <label className="text-sm font-bold" htmlFor="customer_note">
                                {t("Order note")}{" "}
                                <span className="font-normal text-slate-400">{t("(optional)")}</span>
                            </label>
                            <textarea
                                id="customer_note"
                                rows="3"
                                value={form.customer_note}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        customer_note: event.target.value,
                                    }))
                                }
                                placeholder={t("Delivery instructions or anything we should know")}
                                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                        </section>
                    </div>

                    <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:sticky lg:top-28">
                        <h2 className="text-lg font-black sm:text-xl">{t("Order summary")}</h2>
                        <div className="mt-5 max-h-72 space-y-4 overflow-y-auto pr-1">
                            {checkout.items.map((item) => (
                                <div key={item.id} className="flex gap-3">
                                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                                        {productImageUrl(item.image) ? (
                                            <img
                                                {...responsiveImageProps(productImageUrl(item.image), { sizes: "64px", widths: [320] })}
                                                alt=""
                                                className="h-full w-full object-cover"
                                            />
                                        ) : null}
                                        <span className="absolute right-0 top-0 grid h-6 min-w-6 place-items-center rounded-bl-lg bg-slate-900 px-1 text-xs font-bold text-white">
                                            {item.quantity}
                                        </span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="line-clamp-2 text-sm font-bold">
                                            {item.title}
                                        </p>
                                        <BundleItemSummary bundle={item.bundle} />
                                        {formatVariant(item.variant, { includeLabels: true }) && (
                                            <p className="mt-0.5 truncate text-xs text-slate-500">
                                                {formatVariant(item.variant, {
                                                    includeLabels: true,
                                                })}
                                            </p>
                                        )}
                                    </div>
                                    <strong className="text-sm">
                                        {formatCurrency(item.line_total, checkout.currency)}
                                    </strong>
                                </div>
                            ))}
                        </div>
                        <div className="mt-5 space-y-3 border-t border-slate-100 pt-5 text-sm">
                            <div className="rounded-xl bg-slate-50 p-3">
                                {checkout.applied_coupon_code ? (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold text-emerald-700">
                                            {checkout.applied_coupon_code}
                                            {checkout.coupon_error
                                                ? " needs attention"
                                                : " applied"}
                                        </span>
                                        <button
                                            type="button"
                                            title="Remove coupon"
                                            disabled={couponBusy || submitting}
                                            onClick={() => applyCoupon(null)}
                                            className="text-blue-600 underline"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <input
                                            aria-label={t("Coupon code")}
                                            placeholder={t("Coupon code")}
                                            value={couponCode}
                                            disabled={couponBusy || submitting}
                                            onChange={(event) => setCouponCode(event.target.value)}
                                            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2"
                                        />
                                        <button
                                            type="button"
                                            title="Apply coupon"
                                            disabled={
                                                couponBusy || submitting || !couponCode.trim()
                                            }
                                            onClick={() => applyCoupon(couponCode)}
                                            className="rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
                                        >
                                            {couponBusy ? t("Applying…") : t("Apply")}
                                        </button>
                                    </div>
                                )}
                                {couponError ? (
                                    <p role="alert" className="mt-2 text-red-600">
                                        {couponError}
                                    </p>
                                ) : null}
                                {checkout.coupon_error ? (
                                    <p role="alert" className="mt-2 text-red-600">
                                        {checkout.coupon_error} Remove this coupon to continue.
                                    </p>
                                ) : null}
                            </div>
                            <TotalRow
                                label={t("Subtotal")}
                                value={checkout.subtotal}
                                currency={checkout.currency}
                            />
                            {Number(checkout.discount_total) > 0 ? (
                                <TotalRow
                                    label={t("Coupon discount")}
                                    value={`-${checkout.discount_total}`}
                                    currency={checkout.currency}
                                    accent
                                />
                            ) : null}
                            {Number(checkout.promotion?.cashback_amount) > 0 ? (
                                <TotalRow
                                    label="Cashback after completion"
                                    value={`+${checkout.promotion.cashback_amount}`}
                                    currency={checkout.currency}
                                    accent
                                />
                            ) : null}
                            {needsArea ? (
                                <div className="flex justify-between gap-3 text-slate-600">
                                    <span>{t("Shipping")}</span>
                                    <span className="text-right">{t("Choose your area")}</span>
                                </div>
                            ) : (
                                <TotalRow
                                    label={t("Shipping")}
                                    freeLabel={t("Free")}
                                    value={
                                        Number(checkout.shipping_total)
                                            ? checkout.shipping_total
                                            : "Free"
                                    }
                                    currency={checkout.currency}
                                />
                            )}
                            {/* Several shops send several parcels: show what makes up the charge. */}
                            {!needsArea && parcels.length > 1 && Number(checkout.shipping_total) > 0 ? (
                                <ul className="space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                                    {parcels.map((parcel) => (
                                        <li key={parcel.seller_id || 0} className="flex justify-between gap-3">
                                            <span className="truncate">{t("Parcel from {shop}", { shop: parcel.seller || t("our store") })}</span>
                                            <span className="shrink-0">{Number(parcel.charge) > 0 ? formatCurrency(parcel.charge, checkout.currency) : t("Free")}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : null}
                            {paymentFee > 0 ? (
                                <TotalRow
                                    label={t("Cash on delivery charge")}
                                    value={paymentFee}
                                    currency={checkout.currency}
                                />
                            ) : null}
                            {storeCreditApplied > 0 ? (
                                <TotalRow
                                    label="Store Credit"
                                    value={`-${storeCreditApplied.toFixed(2)}`}
                                    currency={checkout.currency}
                                    accent
                                />
                            ) : null}
                        </div>
                        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:mt-0 border-slate-200 bg-white max-lg:px-4 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:shadow-[0_-6px_20px_-12px_rgba(15,23,42,0.3)] lg:block">
                            <div className="flex flex-1 flex-col lg:flex-row lg:justify-between lg:text-lg lg:font-black">
                                <span className="text-xs text-slate-500 lg:text-lg lg:text-[var(--theme-heading)]">{storeCreditApplied > 0 ? t("Amount due") : t("Total")}</span>
                                <span className="text-lg font-black">{formatCurrency(remainingTotal, checkout.currency)}</span>
                            </div>
                        <button
                            type="submit"
                            disabled={
                                submitting ||
                                couponBusy ||
                                areaBusy ||
                                guestBlocked ||
                                !checkout.can_place_order
                            }
                            className="h-12 shrink-0 rounded-xl bg-blue-600 px-6 font-bold text-white hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 lg:mt-5 lg:w-full"
                        >
                            {submitting
                                ? t("Placing order...")
                                : payNow > 0
                                  ? t("Pay {amount}", { amount: formatCurrency(payNow, checkout.currency) })
                                  : t("Place order")}
                        </button>
                        </div>
                        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
                            <LockKeyhole size={13} /> {t("Price and stock are verified securely.")}
                        </p>
                    </aside>
                </div>
            </form>
        </main>
    );
}

function Section({ number, title, icon, children }) {
    return (
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="mb-4 flex items-center gap-3 text-lg font-black sm:mb-5 sm:text-xl">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 text-sm text-blue-700">
                    {number}
                </span>
                {icon}
                {title}
            </h2>
            {children}
        </section>
    );
}

function Field({ label, type = "text", required, value, onChange, autoComplete, className = "" }) {
    return (
        <label className={className}>
            <span className="text-sm font-bold">
                {label}
                {required && <span className="text-red-500"> *</span>}
            </span>
            <input
                required={required}
                type={type}
                autoComplete={autoComplete}
                value={value || ""}
                onChange={(event) => onChange(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
        </label>
    );
}

function TotalRow({ label, value, currency, accent, freeLabel = "Free" }) {
    return (
        <div
            className={`flex justify-between ${accent ? "font-semibold text-emerald-600" : "text-slate-600"}`}
        >
            <span>{label}</span>
            <span>
                {typeof value === "string" && value === "Free"
                    ? freeLabel
                    : value.startsWith?.("-")
                      ? `-${formatCurrency(value.slice(1), currency)}`
                      : formatCurrency(value, currency)}
            </span>
        </div>
    );
}
