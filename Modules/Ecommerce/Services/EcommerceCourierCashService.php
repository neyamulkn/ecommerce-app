<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Models\EcommerceShipment;

/** The parcels couriers have, and the cash they collected but have not paid to the shop yet. */
class EcommerceCourierCashService
{
    public function __construct(private readonly EcommerceOrderPaymentService $payments) {}

    public function parcels(string $tab): Builder
    {
        $query = EcommerceShipment::query()->whereNotNull('courier_provider')->where('ecommerce_shipments.status', '!=', 'cancelled');

        return match ($tab) {
            'moving' => $query->whereIn('courier_state', CourierUpdate::OPEN),
            'cash' => $this->withCash($query),
            'attention' => $query->where(fn (Builder $query) => $query
                ->whereIn('courier_state', [CourierUpdate::ON_HOLD, CourierUpdate::RETURNED])
                ->orWhere(fn (Builder $query) => $query->where('courier_state', CourierUpdate::PARTIAL)->whereNull('cod_received_at'))
                ->orWhereNotNull('courier_error')),
            default => $query,
        };
    }

    /** @return array{moving: int, cash: int, attention: int, cash_totals: list<array{currency: string, amount: string}>} */
    public function summary(): array
    {
        return [
            ...collect(['moving', 'cash', 'attention'])->mapWithKeys(fn (string $tab): array => [$tab => $this->parcels($tab)->count()])->all(),
            'cash_totals' => $this->parcels('cash')
                ->join('ecommerce_orders', 'ecommerce_orders.id', '=', 'ecommerce_shipments.order_id')
                ->groupBy('ecommerce_orders.currency')
                ->selectRaw('ecommerce_orders.currency as currency, SUM(ecommerce_shipments.cod_amount) as amount')
                ->toBase()->get()
                ->map(fn ($row): array => ['currency' => $row->currency, 'amount' => number_format((float) $row->amount, 2, '.', '')])
                ->all(),
        ];
    }

    /**
     * Records the courier's payout as payments on the orders.
     *
     * @param  array{method: string, reference_no?: ?string, parcels: list<array{id: int, amount: float|string}>}  $data
     */
    public function received(array $data, ?int $userId): int
    {
        // One payout is one entry: either every parcel in it is recorded or none is.
        return DB::transaction(function () use ($data, $userId): int {
            foreach ($data['parcels'] as $line) {
                $shipment = $this->withCash(EcommerceShipment::query())->lockForUpdate()->find($line['id'])
                    ?? throw ValidationException::withMessages(['parcels' => 'The cash of one of these parcels was already recorded. Reload the list.']);
                $order = $shipment->order;
                $invoice = $order->activeInvoice()->first();
                $amount = round((float) $line['amount'], 2);

                if ($amount > (float) $invoice?->due_amount + 0.001) {
                    throw ValidationException::withMessages(['parcels' => "Order {$order->order_number} has only {$order->currency} ".number_format((float) $invoice?->due_amount, 2).' left to pay.']);
                }
                if ($amount > 0) {
                    $this->payments->collect($order, [
                        'invoice_id' => $invoice->id,
                        'amount' => $amount,
                        'method' => $data['method'],
                        'reference_no' => $data['reference_no'] ?? null,
                        'note' => "Cash on delivery from {$shipment->courier_name}, parcel {$shipment->shipment_number}",
                    ], $userId);
                }
                $shipment->update(['cod_amount' => $amount, 'cod_received_at' => now()]);
            }

            return count($data['parcels']);
        });
    }

    private function withCash(Builder $query): Builder
    {
        return $query
            ->whereNotNull('courier_provider')
            ->whereIn('courier_state', [CourierUpdate::DELIVERED, CourierUpdate::PARTIAL])
            ->where('ecommerce_shipments.status', '!=', 'cancelled')
            ->where('cod_amount', '>', 0)
            ->whereNull('cod_received_at');
    }
}
