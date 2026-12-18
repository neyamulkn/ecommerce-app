import { ArrowUpRight, ChevronDown, FileText, Plus, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import CommonListDropdown from '@backend/components/dropdown/CommonListDropdown';
import { Button } from '@backend/components/ui/button';
import { TabsContent } from '@backend/components/ui/tabs';
import useCan from '@backend/hooks/useCan';
import { ROUTES } from '@backend/lib/routes';
import { formatCurrency } from '@backend/utils/currencyFormat';
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";

const titleCase = (value) => (
    value
        ? value.charAt(0).toUpperCase() + value.slice(1).replace(/[-_]/g, ' ')
        : '—'
);

function formatDate(value) {
    if (!value) return '—';

    try {
        return adminFormatDate(value);
    } catch {
        return value;
    }
}
const STATUS_CLASSES = {
    draft: 'bg-slate-100 text-slate-700', sent: 'bg-sky-100 text-sky-700', viewed: 'bg-cyan-100 text-cyan-700',
    accepted: 'bg-emerald-100 text-emerald-700', rejected: 'bg-rose-100 text-rose-700', converted: 'bg-violet-100 text-violet-700',
    expired: 'bg-amber-100 text-amber-700', cancelled: 'bg-slate-200 text-slate-700', superseded: 'bg-slate-200 text-slate-600',
};

function StatusBadge({ status }) {
    const normalized = String(status || 'draft').toLowerCase();
    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLASSES[normalized] || STATUS_CLASSES.draft}`}>{titleCase(normalized)}</span>;
}

export default function SalesDocumentsTab({ customerId = null, sourceType = 'customer', sourceId = null, proposals = [], quotations = [] }) {
    const can = useCan();
    const [filter, setFilter] = useState('all');
    const relatedRecordId = sourceId || customerId;
    const isLead = sourceType === 'lead';
    const contextLabel = isLead ? 'lead' : 'customer';
    const sourceQuery = isLead ? `lead_id=${relatedRecordId}&lock_recipient=1` : `customer_id=${relatedRecordId}&lock_customer=1`;
    const documents = [
        ...proposals.map((proposal) => ({ ...proposal, document_type: 'proposal', document_no: proposal.proposal_no, subject: proposal.title, issue_date: proposal.proposal_date })),
        ...quotations.map((quotation) => ({ ...quotation, document_type: 'quotation', document_no: quotation.quotation_no })),
    ].sort((left, right) => new Date(right.issue_date || 0) - new Date(left.issue_date || 0));
    const visibleDocuments = filter === 'all' ? documents : documents.filter((document) => document.document_type === filter);

    return (
        <TabsContent value="sales-documents" className="mt-0">
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div><h3 className="text-sm font-semibold text-slate-900">Proposals & Quotations</h3><p className="mt-0.5 text-xs text-slate-400">Sales documents associated with this {contextLabel}</p></div>
                    {(can('proposals-create') || can('quotations-create')) ? (
                        <CommonListDropdown
                            target="_self"
                            width="w-48"
                            button={<Button type="button" size="sm" title={`Create a proposal or quotation for this ${contextLabel}`}><Plus className="size-4" />Create<ChevronDown className="size-3.5" /></Button>}
                            items={[
                                can('proposals-create') ? { key: 'proposal', label: 'New Proposal', href: `${ROUTES.proposal.create}?${sourceQuery}`, target: '_self', iconComponent: <FileText className="size-4 text-violet-600" /> } : null,
                                can('quotations-create') ? { key: 'quotation', label: 'New Quotation', href: `${ROUTES.quotation.create}?${sourceQuery}`, target: '_self', iconComponent: <ReceiptText className="size-4 text-blue-600" /> } : null,
                            ]}
                        />
                    ) : null}
                </div>
                <div className="border-b border-slate-100 px-5 py-2.5">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                        {[{ key: 'all', label: 'All', count: documents.length }, { key: 'proposal', label: 'Proposals', count: proposals.length }, { key: 'quotation', label: 'Quotations', count: quotations.length }].map((item) => (
                            <button key={item.key} type="button" onClick={() => setFilter(item.key)} aria-pressed={filter === item.key} title={`Show ${item.label.toLowerCase()}`} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${filter === item.key ? 'bg-white text-primary shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800'}`}>
                                {item.label} <span className="ml-1 text-[10px] text-slate-400">{item.count}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1040px] text-sm">
                        <thead><tr className="border-b border-slate-100 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-4 py-3">Type</th><th className="px-4 py-3">Number</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Assigned To</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="w-20 px-4 py-3 text-right">Action</th></tr></thead>
                        <tbody className="divide-y divide-slate-50">
                            {visibleDocuments.map((document) => {
                                const isProposal = document.document_type === 'proposal';
                                const path = isProposal ? ROUTES.proposal.details(document.id) : ROUTES.quotation.details(document.id);
                                return (
                                    <tr key={`${document.document_type}-${document.id}`} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${isProposal ? 'bg-violet-50 text-violet-700' : 'bg-blue-50 text-blue-700'}`}>{isProposal ? 'Proposal' : 'Quotation'}</span></td>
                                        <td className="px-4 py-3"><Link to={path} title={`View ${document.document_type} ${document.document_no}`} className="font-mono text-xs font-semibold text-primary hover:underline">{document.document_no}</Link>{Number(document.revision_no) > 0 ? <p className="mt-1 text-[11px] font-medium text-violet-600">Revision {document.revision_no}</p> : null}</td>
                                        <td className="max-w-72 px-4 py-3 text-slate-600"><p className="truncate" title={document.subject || undefined}>{document.subject || '—'}</p></td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800">{formatCurrency(document.total, document.currency)}</td>
                                        <td className="px-4 py-3">{document.assigned_staff_name ? <span className="font-medium text-slate-700">{document.assigned_staff_name}</span> : <span className="text-slate-400">Unassigned</span>}</td>
                                        <td className="px-4 py-3 text-xs text-slate-500"><p>Issued: <span className="font-medium text-slate-700">{formatDate(document.issue_date)}</span></p><p className="mt-1">Expires: <span className="font-medium text-slate-700">{formatDate(document.expiry_date)}</span></p></td>
                                        <td className="px-4 py-3"><StatusBadge status={document.status} /></td>
                                        <td className="px-4 py-3 text-right"><Button asChild size="icon-sm" variant="outline"><Link to={path} title={`Open ${document.document_type} ${document.document_no}`}><ArrowUpRight /></Link></Button></td>
                                    </tr>
                                );
                            })}
                            {!visibleDocuments.length ? <tr><td colSpan="8" className="px-4 py-12 text-center text-sm text-slate-500">No {filter === 'all' ? 'proposals or quotations' : `${filter}s`} found for this {contextLabel}.</td></tr> : null}
                        </tbody>
                    </table>
                </div>
            </div>
        </TabsContent>
    );
}