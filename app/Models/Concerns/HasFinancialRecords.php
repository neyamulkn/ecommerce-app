<?php

namespace App\Models\Concerns;

use App\Models\Expense;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use Illuminate\Database\Eloquent\Relations\MorphMany;

trait HasFinancialRecords
{
    public function invoices(): MorphMany
    {
        return $this->morphMany(Invoice::class, 'source')
            ->latest('issue_date')
            ->latest();
    }

    public function expenses(): MorphMany
    {
        return $this->morphMany(Expense::class, 'source')
            ->latest('expense_date')
            ->latest();
    }

    public function payments(): MorphMany
    {
        return $this->morphMany(PaymentTransaction::class, 'source')
            ->latest('paid_at')
            ->latest();
    }
}
