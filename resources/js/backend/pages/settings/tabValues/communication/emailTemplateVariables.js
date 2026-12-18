const VARIABLE_META = {
    title: { description: "Notification title", sample: "Order confirmed" },
    message: { description: "Event-specific message", sample: "Your order has been confirmed." },
    recipient_name: { description: "Recipient's display name", sample: "Rahim Ahmed" },
    recipient_email: { description: "Recipient's email address", sample: "rahim@example.com" },
    customer_name: { description: "Customer's display name", sample: "Rahim Ahmed" },
    order_number: { description: "Order reference number", sample: "EC-20260911-A1B2" },
    return_number: { description: "Return reference number", sample: "RET-20260911-01" },
    status_label: { description: "Current readable status", sample: "Approved" },
    action_url: { description: "Relevant order or return link", sample: "https://example.com/account/orders/25" },
    site_name: { description: "Website or business name", sample: "Your Store" },
    site_url: { description: "Website home page", sample: "https://example.com" },
    site_logo: {
        description: "Rendered Email Logo with Main Logo fallback",
        sample: '<img src="https://placehold.co/160x48?text=Your+Store" alt="Your Store" style="max-width:160px">',
    },
    logo_url: { description: "Email logo URL", sample: "https://placehold.co/160x48?text=Your+Store" },
    contact_email: { description: "Business support email", sample: "support@example.com" },
    contact_phone: { description: "Business phone number", sample: "+880 1700-000000" },
    office_address: { description: "Business office address", sample: "Dhaka, Bangladesh" },
    current_year: { description: "Current year", sample: String(new Date().getFullYear()) },
};

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function variableMeta(name) {
    return VARIABLE_META[name] || {
        description: name.replaceAll("_", " "),
        sample: `[${name.replaceAll("_", " ")}]`,
    };
}

export function renderSampleTemplate(value) {
    return String(value || "").replace(VARIABLE_PATTERN, (_token, name) => variableMeta(name).sample);
}

export function unknownTemplateVariables(subject, body, allowedVariables = []) {
    const allowed = new Set(allowedVariables);
    const matches = `${subject || ""}\n${body || ""}`.matchAll(VARIABLE_PATTERN);

    return [...new Set([...matches].map((match) => match[1]).filter((name) => !allowed.has(name)))];
}
