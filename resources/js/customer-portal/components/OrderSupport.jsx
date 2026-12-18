import { MessageCircle, Phone } from "lucide-react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";

import { resolveBuilderLink } from "@/shared/builderLink";

import OrderMessages from "./OrderMessages";

const clean = (value) => String(value || "").trim();

/** The order-page contact settings (Customer portal → Order Support), with the site's numbers as fallback. */
export function useOrderContact(reference) {
    const { site, settings } = useOptionalFrontendSettings() || {};
    const contact = settings?.customer_portal?.booking_contact || {};
    const whatsappNumber = clean(contact.whatsapp_number) || clean(site?.whatsapp_number) || clean(site?.phone);
    const phone = clean(contact.phone) || clean(site?.phone);
    const whatsappLink = contact.whatsapp_enabled !== false && whatsappNumber ? resolveBuilderLink({ type: "whatsapp", value: whatsappNumber }) : "#";
    const message = clean(contact.whatsapp_message || "Hello, I need help with my order {order_number}.")
        .replaceAll("{order_number}", reference || "");

    return {
        whatsapp: whatsappLink !== "#" ? `${whatsappLink}?text=${encodeURIComponent(message)}` : null,
        phone: contact.call_enabled !== false && phone ? phone : null,
    };
}

/**
 * Help with one order on its page: WhatsApp and Call buttons (set in the admin's customer portal
 * settings) and, when the Support Tickets module is on, the written conversation with our team below them.
 */
export default function OrderSupport({ orderId, reference }) {
    const { whatsapp, phone } = useOrderContact(reference);

    return (
        <div id="order-help" className="scroll-mt-24 space-y-4">
            {whatsapp || phone ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="font-bold text-slate-900">Need help with this order?</h3>
                    <p className="mt-1 text-sm text-slate-500">
                        Talk to our team{reference ? <> about <span className="font-semibold text-slate-700">{reference}</span></> : null}.
                    </p>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                        {whatsapp ? (
                            <a
                                href={whatsapp}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#1ebe5b]"
                            >
                                <MessageCircle size={18} /> Chat on WhatsApp
                            </a>
                        ) : null}
                        {phone ? (
                            <a
                                href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition hover:border-blue-300 hover:text-blue-700"
                            >
                                <Phone size={17} /> Call {phone}
                            </a>
                        ) : null}
                    </div>
                </section>
            ) : null}

            {/* Shows nothing when the Support Tickets module is off. */}
            {orderId ? <OrderMessages orderId={orderId} reference={reference} /> : null}
        </div>
    );
}
