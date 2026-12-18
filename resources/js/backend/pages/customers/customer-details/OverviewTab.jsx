import {
    ShoppingBag,
    Building2,
    CalendarClock,
    Clock,
    CreditCard,
    FileText,
    Globe,
    Languages,
    LockKeyhole,
    Mail,
    MapPin,
    MessageSquare,
    Phone,
    ShieldCheck,
    TrendingUp,
    UserRound,
} from 'lucide-react';

import { TabsContent } from '@backend/components/ui/tabs';

import { DetailsSection, InfoRow, SummaryCard } from './CustomerDetailsUi';
import { formatDate, splitCustomerName, titleCase } from './customerProfileUtils';
import ProfileFinancialAmount from './ProfileFinancialAmount';

export default function OverviewTab({ customer, stats }) {
    const fallbackName = splitCustomerName(customer.name);
    const hasPermanentAddress = [
        customer.permanent_country,
        customer.permanent_state,
        customer.permanent_district,
        customer.permanent_city,
        customer.permanent_area,
        customer.permanent_postal_code,
        customer.permanent_address,
    ].some(Boolean);

    return (
        <TabsContent value="overview" className="mt-0 space-y-4">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <SummaryCard icon={ShoppingBag} label="Total Orders" value={stats?.total_orders ?? 0} tone="slate" />
                <SummaryCard icon={TrendingUp} label="Total Charges" value={<ProfileFinancialAmount totals={stats?.financial_totals} field="total_spent" fallback={stats?.total_spent} currency={stats?.currency} />} sub="Total amount charged to this customer" tone="emerald" />
                <SummaryCard icon={CreditCard} label="Due Amount" value={<ProfileFinancialAmount totals={stats?.financial_totals} field="total_due" fallback={stats?.total_due} currency={stats?.currency} />} sub="Draft invoices excluded" tone={stats?.financial_totals?.some((total) => total.total_due > 0) ? 'red' : 'slate'} />
                <SummaryCard
                    icon={Clock}
                    label="Latest Order"
                    value={stats?.last_order?.order_number || 'None'}
                    sub={stats?.last_order ? formatDate(stats.last_order.date) : null}
                    tone="blue"
                />
            </div>

            <DetailsSection title="Basic Information" description="Core profile details and communication preferences.">
                {customer.customer_type === 'individual' ? (
                    <>
                        <InfoRow icon={UserRound} label="First Name" value={customer.first_name || fallbackName.firstName} />
                        <InfoRow icon={UserRound} label="Last Name" value={customer.last_name || fallbackName.lastName} />
                        {hasDetail(customer.company_name) ? <InfoRow icon={Building2} label="Company Name" value={customer.company_name} /> : null}
                        <InfoRow icon={UserRound} label="Gender" value={titleCase(customer.gender)} />
                        <InfoRow icon={CalendarClock} label="Date of Birth" value={formatDate(customer.date_of_birth)} />
                        {hasDetail(customer.nationality) ? <InfoRow icon={Globe} label="Nationality" value={customer.nationality} /> : null}
                    </>
                ) : (
                    <>
                        {hasDetail(customer.company_name) ? <InfoRow icon={Building2} label="Company Name" value={customer.company_name} /> : null}
                        {hasDetail(customer.contact_person) ? <InfoRow icon={UserRound} label="Contact Person" value={customer.contact_person} /> : null}
                        {hasDetail(customer.designation) ? <InfoRow icon={Building2} label="Designation" value={customer.designation} /> : null}
                        {hasDetail(customer.trade_license_no) ? <InfoRow icon={FileText} label="Trade License No." value={customer.trade_license_no} mono /> : null}
                    </>
                )}
                {hasDetail(customer.website) ? <InfoRow icon={Globe} label="Website" value={customer.website} /> : null}
                {hasDetail(customer.national_id) ? <InfoRow icon={FileText} label="National ID" value={customer.national_id} mono /> : null}
                <InfoRow icon={Languages} label="Preferred Language" value={customer.preferred_language} />
                <InfoRow icon={Globe} label="Timezone" value={customer.timezone || 'Browser / business default'} />
                <InfoRow icon={ShieldCheck} label="Customer Code" value={customer.customer_code} mono />
                {hasDetail(customer.source) ? <InfoRow icon={Globe} label="Source" value={customer.source} /> : null}
                <InfoRow icon={UserRound} label="Assigned To" value={customer.assignee?.name || 'Unassigned'} />
                {hasDetail(customer.creator?.name) ? <InfoRow icon={UserRound} label="Created By" value={customer.creator.name} /> : null}
                <InfoRow icon={CalendarClock} label="Registered" value={formatDate(customer.created_at)} />
                <div className="sm:col-span-2 xl:col-span-3">
                    <InfoRow icon={MessageSquare} label="Customer Notes" value={customer.notes} multiline />
                </div>
            </DetailsSection>

            <DetailsSection title="Address">
                <InfoRow icon={Globe} label="Country" value={customer.present_country || customer.country} />
                <InfoRow icon={MapPin} label="State / Province / Region" value={customer.present_state || customer.state} />
                <InfoRow icon={MapPin} label="City" value={customer.present_city || customer.city} />
                <InfoRow icon={MapPin} label="Postal Code" value={customer.present_postal_code || customer.zip_code} />
                <div className="sm:col-span-2 xl:col-span-3">
                    <InfoRow icon={MapPin} label="Street Address" value={customer.present_address || customer.address} multiline />
                </div>
            </DetailsSection>

            {hasPermanentAddress && !customer.same_address ? (
                <DetailsSection title="Permanent Address">
                    <InfoRow icon={Globe} label="Country" value={customer.permanent_country} />
                    <InfoRow icon={MapPin} label="State / Province / Region" value={customer.permanent_state} />
                    <InfoRow icon={MapPin} label="City" value={customer.permanent_city} />
                    <InfoRow icon={MapPin} label="Postal Code" value={customer.permanent_postal_code} />
                    <div className="sm:col-span-2 xl:col-span-3">
                        <InfoRow icon={MapPin} label="Street Address" value={customer.permanent_address} multiline />
                    </div>
                </DetailsSection>
            ) : null}

            <DetailsSection title="Emergency Contact">
                <InfoRow icon={UserRound} label="Contact Name" value={customer.emergency_contact_name} />
                <InfoRow icon={UserRound} label="Relationship" value={titleCase(customer.emergency_relationship)} />
                <InfoRow icon={Phone} label="Phone" value={customer.emergency_phone} />
                <InfoRow icon={Phone} label="WhatsApp" value={customer.emergency_whatsapp} />
                <div className="sm:col-span-2 xl:col-span-3">
                    <InfoRow icon={MapPin} label="Address" value={customer.emergency_address} multiline />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                    <InfoRow icon={MessageSquare} label="Notes" value={customer.emergency_notes} multiline />
                </div>
            </DetailsSection>

            <DetailsSection title="Customer Login Access">
                <InfoRow icon={LockKeyhole} label="Portal Access" value={customer.portal_enabled ? 'Enabled' : 'Disabled'} />
                <InfoRow icon={Mail} label="Portal Login Email" value={customer.portal_user?.email} />
            </DetailsSection>
        </TabsContent>
    );
}

function hasDetail(value) {
    return value !== null && value !== undefined && String(value).trim() !== '';
}
