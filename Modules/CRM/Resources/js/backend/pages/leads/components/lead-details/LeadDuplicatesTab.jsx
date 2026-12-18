import { Badge } from "@backend/components/ui/badge";
import { display, label } from "../../../../utils/crmFormatters";
import EmptyState from "./EmptyState";

export default function LeadDuplicatesTab({ rows }) {
    return (
        <section className="rounded-md border bg-white p-4">
            <h2 className="text-base font-semibold">Duplicate Detection</h2>
            <p className="mt-1 text-sm text-muted-foreground">Possible duplicate leads by email, phone, company, name, or source.</p>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {rows.length === 0 ? <EmptyState message="No possible duplicate leads found." /> : rows.map((row) => (
                    <div key={row.id} className="rounded-md border bg-slate-50 p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="font-semibold">{row.name}</div>
                                <div className="mt-1 text-sm text-muted-foreground">{row.lead_code} - {row.company_name || "No company"}</div>
                            </div>
                            <Badge variant="outline">{display(row.status)}</Badge>
                        </div>
                        <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
                            <div>{row.email || "No email"}</div>
                            <div>{row.phone || "No phone"}</div>
                            <div>{row.source ? label(row.source) : "Unknown source"}</div>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
