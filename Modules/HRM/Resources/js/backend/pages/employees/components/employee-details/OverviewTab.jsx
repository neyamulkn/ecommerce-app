import { formatDate } from "@backend/utils/adminDateTimeFormat";

export default function OverviewTab({ employee }) {
    return (
        <div className="space-y-4">
            <Section
                title="Basic Information"
                description="Personal and identity information for this employee."
            >
                <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
                    <Detail label="Full Name" value={employee.name} />
                    <Detail label="Employee ID" value={employee.employee_number} />
                    <Detail label="Personal Email" value={employee.personal_email} />
                    <Detail label="Phone Number" value={employee.phone} />
                    <Detail label="Date of Birth" value={formatDate(employee.date_of_birth)} />
                    <Detail label="Gender" value={titleCase(employee.gender)} />
                    <Detail label="Nationality" value={employee.nationality} />
                    <Detail label="Blood Group" value={employee.blood_group} />
                    <Detail label="Marital Status" value={titleCase(employee.marital_status)} />
                </div>
            </Section>

            <div className="grid gap-4 xl:grid-cols-2">
                <Section title="Address" description="Present and permanent address information.">
                    <div className="space-y-5">
                        <AddressBlock label="Present Address" value={formatAddress(employee, "present")} />
                        <AddressBlock
                            label="Permanent Address"
                            value={employee.same_address ? "Same as present address" : formatAddress(employee, "permanent")}
                        />
                    </div>
                </Section>

                <Section title="Emergency Contact" description="Primary contact for urgent situations.">
                    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                        <Detail label="Contact Name" value={employee.emergency_contact_name} />
                        <Detail label="Relationship" value={employee.emergency_relationship} />
                        <Detail label="Phone Number" value={employee.emergency_phone} />
                        <Detail label="WhatsApp" value={employee.emergency_whatsapp} />
                        <div className="sm:col-span-2">
                            <Detail label="Address" value={employee.emergency_address} />
                        </div>
                        {employee.emergency_notes ? (
                            <div className="sm:col-span-2">
                                <Detail label="Internal Notes" value={employee.emergency_notes} />
                            </div>
                        ) : null}
                    </div>
                </Section>
            </div>

            <Section title="Staff Access" description="Admin login connected to this HR profile.">
                {employee.user ? (
                    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
                        <Detail label="Staff Name" value={employee.user.name} />
                        <Detail label="Staff Email" value={employee.user.email} />
                        <Detail label="Account Status" value={titleCase(employee.user.status)} />
                        <Detail label="Login Access" value="Linked staff account" />
                    </div>
                ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5">
                        <p className="text-sm font-medium text-slate-700">No staff login linked</p>
                        <p className="mt-1 text-sm text-slate-500">This employee currently has no access to the admin workspace.</p>
                    </div>
                )}
            </Section>
        </div>
    );
}

function Section({ title, description, children }) {
    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-100 px-5 py-4 md:px-6">
                <h2 className="text-base font-semibold text-slate-950">{title}</h2>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
            </header>
            <div className="px-5 py-5 md:px-6 md:py-6">{children}</div>
        </section>
    );
}

function Detail({ label, value }) {
    return (
        <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1.5 break-words text-sm font-semibold leading-6 text-slate-900">{value || "-"}</p>
        </div>
    );
}

function AddressBlock({ label, value }) {
    return (
        <div className="rounded-lg bg-slate-50/70 px-4 py-3.5 ring-1 ring-inset ring-slate-100">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1.5 text-sm font-medium leading-6 text-slate-800">{value || "-"}</p>
        </div>
    );
}

function formatAddress(employee, prefix) {
    return [
        employee[`${prefix}_address`],
        employee[`${prefix}_city`],
        employee[`${prefix}_state`],
        employee[`${prefix}_postal_code`],
        employee[`${prefix}_country`],
    ].filter(Boolean).join(", ");
}

function titleCase(value) {
    if (!value) return "-";

    return String(value).replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
