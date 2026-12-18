import { toOptions } from "./crmFormatters";

export function crmActivityFilterFields({ staffOptions = [], authorField, authorLabel, dateLabel, relatedEntity }) {
    return [
        { name: authorField, label: authorLabel, type: "select", placeholder: `All ${authorLabel === "Author" ? "Authors" : "Uploaders"}`, options: toOptions(staffOptions) },
        { name: "date_from", endName: "date_to", label: dateLabel, type: "date-range", placeholder: "Select date range" },
        { name: "related_entity", label: "Related To", type: "select", placeholder: "All Leads & Customers", options: [{ value: "lead", label: "Lead" }, { value: "customer", label: "Customer" }] },
        ...(["lead", "customer"].includes(relatedEntity) ? [{
            name: "related_id",
            label: relatedEntity === "lead" ? "Lead" : "Customer",
            type: "async-searchable-select",
            endpoint: `/crm/related-records/${relatedEntity}`,
            placeholder: relatedEntity === "lead" ? "Search and select lead" : "Search and select customer",
            emptyMessage: "No matching records found.",
        }] : []),
    ];
}
