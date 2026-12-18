import DataTableFilters from '@backend/components/table/DataTableFilters';

const invoiceStatuses = [
    { label: 'Draft', value: 'draft' }, { label: 'Unpaid', value: 'unpaid' },
    { label: 'Partial', value: 'partial' }, { label: 'Paid', value: 'paid' },
    { label: 'Due', value: 'outstanding' }, { label: 'Overdue', value: 'overdue' },
    { label: 'Cancelled', value: 'cancelled' }, { label: 'Void', value: 'void' },
];
const expenseStatuses = invoiceStatuses.filter((option) => option.value !== 'outstanding');
const transactionStatuses = ['completed', 'pending', 'failed', 'cancelled'].map((value) => ({
    value, label: value.charAt(0).toUpperCase() + value.slice(1),
}));
const transactionTypes = [
    { label: 'Payment', value: 'payment' }, { label: 'Deposit', value: 'deposit' },
    { label: 'Refund', value: 'refund' }, { label: 'Adjustment', value: 'adjustment' },
    { label: 'Expense Payment', value: 'expense_payment' },
];

export default function FinanceHistoryFilters({ section, history }) {
    const isTransactions = section === 'transactions';
    const title = { invoices: 'Invoices', transactions: 'Transaction History', expenses: 'Expenses' }[section];

    return (
        <DataTableFilters
            title={title}
            variant="dropdown"
            fields={[
                { name: 'search', type: 'search', placeholder: 'Search number or reference...', showInToolbar: true },
                { name: 'status', type: 'select', label: 'Status', placeholder: 'All Statuses', options: isTransactions ? transactionStatuses : section === 'expenses' ? expenseStatuses : invoiceStatuses },
                ...(isTransactions ? [{ name: 'type', type: 'select', label: 'Type', placeholder: 'All Types', options: transactionTypes }] : []),
                { name: 'date_from', type: 'date', label: 'Date From' },
                { name: 'date_to', type: 'date', label: 'Date To' },
            ]}
            filters={history.filters}
            setFilters={history.setFilters}
            manual={false}
            debounceMs={400}
            onSearch={history.submitFilters}
            onReset={history.resetFilters}
        />
    );
}
