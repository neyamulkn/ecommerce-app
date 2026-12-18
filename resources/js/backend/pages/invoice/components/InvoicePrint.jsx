import InvoiceDocument from "./InvoiceDocument";

export default function InvoicePrint({ invoice }) {
    return (
        <>
            <style>{PRINT_STYLES}</style>
            <div id="invoice-print-area">
                <InvoiceDocument invoice={invoice} showPaymentsApplied />
            </div>
        </>
    );
}

const PRINT_STYLES = `
@media print {
    @page {
        size: A4 portrait;
        margin: 12mm;
    }

    html,
    body {
        background: #ffffff !important;
    }

    body.invoice-print-mode > *:not(#invoice-print-portal) {
        display: none !important;
    }

    body.invoice-print-mode #invoice-print-portal {
        display: block !important;
    }

    body.invoice-print-mode #invoice-print-portal #invoice-print-area,
    body.invoice-print-mode #invoice-print-portal #invoice-print-area > article {
        position: static !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
    }

    body.invoice-print-mode #invoice-print-portal #invoice-print-area .invoice-keep-together,
    body.invoice-print-mode #invoice-print-portal #invoice-print-area tr {
        break-inside: avoid;
        page-break-inside: avoid;
    }

    body.invoice-print-mode #invoice-print-portal #invoice-print-area .rich-text-content {
        overflow: visible !important;
    }

    body.invoice-print-mode #invoice-print-portal #invoice-print-area thead {
        display: table-header-group;
    }
}
`;
