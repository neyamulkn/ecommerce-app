<?php

namespace App\Services;

use App\Exports\ProfitLossReportExport;
use Maatwebsite\Excel\Excel as ExcelFormat;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ProfitLossReportExportService
{
    public function __construct(private readonly ProfitLossReportService $reports) {}

    public function download(array $filters): BinaryFileResponse
    {
        $content = $filters['content'];
        $format = $filters['format'];
        $report = $this->reports->exportData($filters, $content === 'detailed');
        $rows = $this->rows($report, $content);
        $filename = sprintf(
            'profit-loss-%s-to-%s.%s',
            $report['filters']['date_from'],
            $report['filters']['date_to'],
            $format,
        );

        return Excel::download(
            new ProfitLossReportExport($rows),
            $filename,
            $format === 'csv' ? ExcelFormat::CSV : ExcelFormat::XLSX,
        );
    }

    private function rows(array $report, string $content): array
    {
        $filters = $report['filters'];
        $summary = $report['summary'];
        $balances = $report['invoice_expense_summary'];
        $basisLabel = $filters['basis'] === 'cash' ? 'Cash (Paid Only)' : 'Accrual (Paid + Due)';
        $rows = [
            ['Profit & Loss Report'],
            ['Calculation Basis', $basisLabel],
            ['Currency', $filters['currency']],
            ['Period', $filters['date_from'].' to '.$filters['date_to']],
            ['Generated At', $report['generated_at']],
            [],
            ['Summary'],
            ['Metric', 'Current Period', 'Previous Period', 'Change %'],
            [$filters['basis'] === 'cash' ? 'Income Received' : 'Invoice Revenue', $summary['income']['amount'], $summary['income']['previous_amount'], $summary['income']['change']],
            ['Customer Refunds', $summary['refunds']['amount'], $summary['refunds']['previous_amount'], $summary['refunds']['change']],
            ['Net Income', $summary['net_income']],
            [$filters['basis'] === 'cash' ? 'Expenses Paid' : 'Approved Expenses', $summary['expenses']['amount'], $summary['expenses']['previous_amount'], $summary['expenses']['change']],
            [$summary['profit']['amount'] >= 0 ? 'Net Profit' : 'Net Loss', $summary['profit']['amount'], $summary['profit']['previous_amount'], $summary['profit']['change']],
            ['Profit Margin %', $summary['margin']],
            [],
            ['Invoice & Expense Balances'],
            ['Type', 'Records', 'Total', 'Paid', 'Due', 'Paid Count', 'Partial Count', 'Unpaid Count', 'Overdue Count', 'Overdue Amount'],
            $this->balanceRow('Invoices', $balances['invoices']),
            $this->balanceRow('Expenses', $balances['expenses']),
            [],
            ['Top Income Sources'],
            ['Source', 'Amount'],
            ...array_map(fn (array $row): array => [$row['name'], $row['amount']], $report['income_sources']),
            [],
            ['Top Expense Categories'],
            ['Category', 'Expense Records', 'Amount'],
            ...array_map(fn (array $row): array => [$row['name'], $row['count'], $row['amount']], $report['expense_categories']),
            [],
            ['Payment Methods'],
            ['Method', 'Transactions', 'Income', 'Expenses Paid', 'Refunds', 'Net'],
            ...array_map(fn (array $row): array => [$row['method'], $row['count'], $row['income'], $row['expenses'], $row['refunds'], $row['net']], $report['payment_methods']),
        ];

        if ($content !== 'detailed') {
            return $rows;
        }

        $transactionHeading = $filters['basis'] === 'cash' ? 'Transaction Amount' : 'Paid';
        $rows[] = [];
        $rows[] = ['Full Details'];
        $rows[] = ['Date', 'Record', 'Party', 'Module', 'Type', 'Payment Status', 'Record Total', $transactionHeading, 'Current Due', 'Report Amount'];

        foreach ($report['records'] as $row) {
            $rows[] = [$row['date'], $row['number'], $row['party'], $row['module'], $row['type'], $row['payment_status'], $row['total'], $row['paid'], $row['due'], $row['amount']];
        }

        return $rows;
    }

    private function balanceRow(string $label, array $values): array
    {
        return [$label, $values['count'], $values['total'], $values['paid'], $values['due'], $values['paid_count'], $values['partial_count'], $values['unpaid_count'], $values['overdue_count'], $values['overdue_amount']];
    }
}
