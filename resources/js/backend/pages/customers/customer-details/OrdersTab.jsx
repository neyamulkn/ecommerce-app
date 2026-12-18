import { ArrowUpRight, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';

import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import { Badge } from '@backend/components/ui/badge';
import { Button } from '@backend/components/ui/button';
import { TabsContent } from '@backend/components/ui/tabs';
import { formatCurrency } from '@backend/utils/currencyFormat';

import { formatDate, orderDetailsPath, titleCase } from './customerProfileUtils';

const COLUMNS = [
    { key: 'reference', label: 'Order', minWidth: '190px' },
    { key: 'placed_at', label: 'Placed', minWidth: '150px' },
    { key: 'total', label: 'Total', minWidth: '140px' },
    { key: 'payment', label: 'Payment', minWidth: '130px' },
    { key: 'status', label: 'Status', minWidth: '140px' },
    { key: 'managed_by', label: 'Managed By', minWidth: '170px' },
    { key: 'actions', label: '', width: '72px', headerClassName: 'text-right' },
];

const ORDER_STATUS_STYLES = {
    pending: 'border-amber-200 bg-amber-50 text-amber-700',
    confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    processing: 'border-sky-200 bg-sky-50 text-sky-700',
    shipped: 'border-violet-200 bg-violet-50 text-violet-700',
    completed: 'border-green-200 bg-green-50 text-green-700',
    delivered: 'border-green-200 bg-green-50 text-green-700',
    on_hold: 'border-orange-200 bg-orange-50 text-orange-700',
    cancelled: 'border-rose-200 bg-rose-50 text-rose-700',
    refunded: 'border-slate-200 bg-slate-50 text-slate-700',
};

const PAYMENT_STATUS_STYLES = {
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    partial: 'border-amber-200 bg-amber-50 text-amber-700',
    partially_paid: 'border-amber-200 bg-amber-50 text-amber-700',
    unpaid: 'border-rose-200 bg-rose-50 text-rose-700',
    pending: 'border-amber-200 bg-amber-50 text-amber-700',
    refunded: 'border-sky-200 bg-sky-50 text-sky-700',
};

const NEUTRAL = 'border-slate-200 bg-slate-50 text-slate-700';

function StatusBadge({ status, styles, label }) {
    const normalized = String(status || '').toLowerCase();

    return <Badge variant="outline" className={styles[normalized] || NEUTRAL}>{label || titleCase(normalized)}</Badge>;
}

/** The customer's recent store orders (from the customer profile payload), each linking to its admin order page. */
export default function OrdersTab({ orders }) {
    return (
        <TabsContent value="orders" className="mt-0">
            <div className="overflow-hidden rounded-xl bg-white shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Orders</h3>
                        <p className="mt-0.5 text-xs text-slate-400">Recent orders placed by this customer</p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                        <Link to="/admin/ecommerce/orders">All orders</Link>
                    </Button>
                </div>
                <DataTable
                    columns={COLUMNS}
                    data={orders}
                    className="rounded-b-xl border-x-0 border-b-0"
                    notFoundMessage="Customer orders will appear here once available."
                    renderRow={(order) => {
                        const path = orderDetailsPath(order);

                        return (
                            <DataTableRow key={order.id}>
                                <DataTableCell>
                                    <div className="flex items-center gap-3">
                                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><ShoppingBag className="size-4" /></div>
                                        <Link to={path} className="truncate font-semibold text-cGray900 hover:text-cPrimary700" title={`View order ${order.order_number}`}>{order.order_number}</Link>
                                    </div>
                                </DataTableCell>
                                <DataTableCell className="whitespace-nowrap text-sm text-cGray700">{formatDate(order.placed_at || order.created_at)}</DataTableCell>
                                <DataTableCell className="whitespace-nowrap text-sm font-medium text-cGray800">{formatCurrency(order.grand_total, order.currency)}</DataTableCell>
                                <DataTableCell><StatusBadge status={order.payment_status} styles={PAYMENT_STATUS_STYLES} /></DataTableCell>
                                <DataTableCell>
                                    <StatusBadge
                                        status={order.order_status}
                                        styles={ORDER_STATUS_STYLES}
                                        label={order.order_status === 'completed' ? 'Delivered' : undefined}
                                    />
                                </DataTableCell>
                                <DataTableCell><p className={`truncate text-sm font-medium ${order.assignee?.name ? 'text-cGray800' : 'text-orange-600'}`}>{order.assignee?.name || 'Unassigned'}</p></DataTableCell>
                                <DataTableCell className="text-right"><Button asChild size="icon-sm" variant="outline"><Link to={path} title={`Open order ${order.order_number}`}><ArrowUpRight /></Link></Button></DataTableCell>
                            </DataTableRow>
                        );
                    }}
                />
            </div>
        </TabsContent>
    );
}
