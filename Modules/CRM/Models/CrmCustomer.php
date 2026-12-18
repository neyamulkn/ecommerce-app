<?php

namespace Modules\CRM\Models;

use App\Models\Customer;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Modules\CRM\Models\Concerns\BelongsToCrmStaff;

class CrmCustomer extends Customer
{
    use BelongsToCrmStaff;

    protected $table = 'customers';

    public function leads(): HasMany
    {
        return $this->hasMany(CrmLead::class, 'customer_id');
    }

    public function notes(): MorphMany
    {
        return $this->morphMany(CrmNote::class, 'related');
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(CrmDocument::class, 'related');
    }

    public function followUps(): MorphMany
    {
        return $this->morphMany(CrmFollowUp::class, 'related');
    }

}
