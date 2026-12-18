import {
    ArrowLeft,
    Clock,
    CreditCard,
    FileText,
    Mail,
    MapPin,
    Pencil,
    Phone,
    ShoppingBag,
    UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import Avatar from '@backend/components/common/Avatar';
import SalesDocumentsTab from '@backend/components/finance/SalesDocumentsTab';
import { Button } from '@backend/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@backend/components/ui/tabs';
import useCan from '@backend/hooks/useCan';
import { ROUTES } from '@backend/lib/routes';
import { customerService } from '@backend/services/customerService';
import { toastNotify } from '@backend/utils/toast';

import ActivityTab from './customer-details/ActivityTab';
import OrdersTab from './customer-details/OrdersTab';
import { InfoRow } from './customer-details/CustomerDetailsUi';
import { orderDetailsPath, titleCase } from './customer-details/customerProfileUtils';
import DocumentsTab from './customer-details/DocumentsTab';
import FinanceTab from './customer-details/FinanceTab';
import OverviewTab from './customer-details/OverviewTab';
import CustomerFormDrawer from './CustomerFormDrawer';

// ─── style maps ───────────────────────────────────────────────────────────────
const STATUS_CLS = {
    active:   'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200',
    inactive: 'bg-slate-100 text-slate-500',
    blocked:  'bg-red-100 text-red-700 ring-1 ring-red-200',
};
const PROFILE_TAB_KEYS = new Set([
    'overview',
    'orders',
    'sales-documents',
    'finance',
    'documents',
    'activity',
]);

function resolveProfileTab(searchParams) {
    const requestedTab = searchParams.get('tab');
    if (requestedTab === 'payments') return 'finance';
    return PROFILE_TAB_KEYS.has(requestedTab) ? requestedTab : 'overview';
}

export default function CustomerProfile() {
    const { id } = useParams();

    const can = useCan();

    const [searchParams, setSearchParams] = useSearchParams();

    const [loading, setLoading]       = useState(true);
    const [activeTab, setActiveTab]   = useState(() => resolveProfileTab(searchParams));
    const [customer, setCustomer]     = useState(null);
    const [stats, setStats]           = useState(null);
    const [orders, setOrders]         = useState([]);
    const [proposals, setProposals]   = useState([]);
    const [quotations, setQuotations] = useState([]);
    const [payments, setPayments]     = useState([]);
    const [paymentsMeta, setPaymentsMeta] = useState({});
    const [paymentSummary, setPaymentSummary] = useState([]);
    const [counts, setCounts] = useState({});
    const [financeCounts, setFinanceCounts] = useState({});
    const [activities, setActivities] = useState([]);
    const [documents, setDocuments]   = useState([]);
    const [editOpen, setEditOpen]     = useState(false);
    const [reloadKey, setReloadKey]   = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        customerService.profile(id)
            .then((r) => {
                if (!alive) return;
                setCustomer(r.data || null);
                setStats(r.stats || null);
                setOrders(r.orders || []);
                setProposals(r.proposals || []);
                setQuotations(r.quotations || []);
                setPayments(r.payments || []);
                setPaymentsMeta(r.payments_meta || {});
                setPaymentSummary(r.payment_summary || []);
                setCounts(r.counts || {});
                setFinanceCounts(r.finance_counts || {});
                setActivities((r.activities || []).map((activity) => ({
                    ...activity,
                    related_label: activity.order_number,
                    related_url: activity.order_id
                        ? orderDetailsPath({ id: activity.order_id })
                        : null,
                })));
                setDocuments((r.documents || []).map((document) => ({
                    ...document,
                    related_url: document.related_url || (document.order ? orderDetailsPath(document.order) : null),
                })));
            })
            .catch((e) => toastNotify.error(e.response?.data?.message || 'Failed to load'))
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [id, reloadKey]);


    useEffect(() => {
        const nextTab = resolveProfileTab(searchParams);

        setActiveTab((current) => (current === nextTab ? current : nextTab));
    }, [searchParams]);

    const changeActiveTab = (nextTab) => {
        setActiveTab(nextTab);
        const nextSearchParams = new URLSearchParams(searchParams);
        if (nextTab !== 'finance') nextSearchParams.delete('finance');

        if (nextTab === 'overview') {
            nextSearchParams.delete('tab');
        } else {
            nextSearchParams.set('tab', nextTab);
        }

        setSearchParams(nextSearchParams, { replace: true });
    };

    const tabs = [
        { key: 'overview',   label: 'Overview',   icon: UserRound },
        { key: 'orders',     label: 'Orders',     icon: ShoppingBag, badge: stats?.total_orders || null },
        { key: 'sales-documents', label: 'Proposals & Quotations', icon: FileText, badge: (Number(counts.proposals || 0) + Number(counts.quotations || 0)) || null },
        { key: 'finance',   label: 'Finance',   icon: CreditCard },
        { key: 'documents',  label: 'Documents',  icon: FileText, badge: documents.length || null },
        { key: 'activity',   label: 'Activity',   icon: Clock },
    ];

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                Loading customer…
            </div>
        );
    }

    if (!customer) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-2">
                <p className="text-sm text-slate-500">Customer not found.</p>
                <Button asChild variant="outline" size="sm"><Link to={ROUTES.customers.list}><ArrowLeft className="mr-1 size-3.5" /> Back</Link></Button>
            </div>
        );
    }

    return (
        <div className="min-h-screen p-4 md:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                    <Button asChild variant="ghost" size="sm" className="-ml-3 gap-1.5 text-slate-500 hover:text-slate-900">
                        <Link to={ROUTES.customers.list}><ArrowLeft className="size-4" /> Back to Customers</Link>
                    </Button>
                    <h1 className="mt-2 text-xl font-bold text-slate-900">Customer Details</h1>
                    <p className="mt-1 text-sm text-slate-500">View and manage customer information, documents, payments, and activity.</p>
                </div>
                {can('customers-edit') ? <Button type="button" size="sm" className="gap-1.5" onClick={() => setEditOpen(true)}>
                    <Pencil className="size-4" /> Edit Customer
                </Button> : null}
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">

                {/* ── LEFT SIDEBAR ── */}
                <aside className="shrink-0 space-y-4 lg:w-72 xl:w-80">

                    {/* Profile card */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="h-16 bg-gradient-to-r from-slate-700 to-slate-900" />
                        <div className="-mt-8 flex flex-col items-center px-4 pb-4">
                            <Avatar name={customer.name} size={64}
                                className="ring-4 ring-white shadow-md" />
                            <h2 className="mt-2 text-center text-base font-bold text-slate-900">{customer.name}</h2>
                            {customer.customer_type === 'company' && customer.contact_person && (
                                <p className="mt-0.5 text-center text-xs text-slate-400">
                                    Contact: {customer.contact_person}
                                </p>
                            )}
                            <p className="mt-1 font-mono text-[11px] text-slate-400">{customer.customer_code}</p>

                            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[customer.status] || 'bg-gray-100'}`}>
                                    {titleCase(customer.status)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Contact info */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Contact</p>
                        <div className="space-y-3">
                            <InfoRow icon={Phone} label="Phone"     value={customer.phone} />
                            <InfoRow icon={Mail}  label="Email"     value={customer.email} />
                            {customer.whatsapp_number && (
                                <InfoRow icon={Phone} label="WhatsApp" value={customer.whatsapp_number} />
                            )}
                            {(customer.present_city || customer.city || customer.present_country || customer.country) && (
                                <InfoRow icon={MapPin} label="Location"
                                    value={[
                                        customer.present_city || customer.city,
                                        customer.present_country || customer.country,
                                    ].filter(Boolean).join(', ')} />
                            )}
                        </div>
                    </div>

                    {/* Tags */}
                    {customer.tags?.length ? (
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Tags</p>
                            <div className="flex flex-wrap gap-1.5">
                                {customer.tags.map((tag) => (
                                    <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{tag}</span>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </aside>

                {/* ── MAIN CONTENT ── */}
                <div className="min-w-0 flex-1">
                    <Tabs value={activeTab} onValueChange={changeActiveTab}>

                        {/* Tab bar */}
                        <div className="mb-4 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
                            <TabsList className="h-auto min-w-max justify-start gap-1 bg-transparent p-0">
                                {tabs.map(({ key, label, icon: Icon, badge }) => (
                                    <TabsTrigger key={key} value={key}
                                        className="group relative h-10 gap-2 rounded-lg px-3 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 data-[state=active]:bg-slate-950 data-[state=active]:text-white data-[state=active]:shadow-sm"
                                    >
                                        <Icon className="size-4" />
                                        <span>{label}</span>
                                        {badge ? (
                                            <span className="ml-0.5 flex size-4 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white group-data-[state=active]:bg-white group-data-[state=active]:text-slate-900">
                                                {badge}
                                            </span>
                                        ) : null}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </div>

                        <OverviewTab customer={customer} stats={stats} />
                        <OrdersTab orders={orders} />
                        <SalesDocumentsTab customerId={customer.id} proposals={proposals} quotations={quotations} />
                        <DocumentsTab
                            customerId={customer.id}
                            documents={documents}
                            onUploaded={() => setReloadKey((current) => current + 1)}
                        />
                        <FinanceTab key={`${customer.id}-${reloadKey}`} customerId={customer.id} payments={payments} paymentsMeta={paymentsMeta} summary={paymentSummary} stats={stats} counts={financeCounts} />
                        <ActivityTab activities={activities} />

                    </Tabs>
                </div>
            </div>

            <CustomerFormDrawer
                open={editOpen}
                onClose={() => setEditOpen(false)}
                customer={customer}
                onSuccess={() => setReloadKey((current) => current + 1)}
            />

        </div>
    );
}
