<?php

namespace Database\Seeders;

use App\Models\SettingOption;
use App\Models\Supplier;
use App\Models\User;
use App\Services\CurrencyService;
use App\Services\FinanceSettingsService;
use App\Services\SupplierService;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Seeder;
use LogicException;

class SupplierSeeder extends Seeder
{
    public function run(): void
    {
        $suppliers = $this->suppliers();
        $typeKeys = collect($suppliers)->pluck('type_key')->unique()->values();
        $supplierTypes = SettingOption::query()
            ->forModule(SupplierService::TYPE_MODULE)
            ->forGroup(SupplierService::TYPE_GROUP)
            ->where('is_active', true)
            ->whereIn('key', $typeKeys)
            ->get(['key'])
            ->keyBy('key');

        $missingTypes = $typeKeys->diff($supplierTypes->keys());

        if ($missingTypes->isNotEmpty()) {
            throw new LogicException(
                'Seed the global supplier types before suppliers. Missing: '.$missingTypes->join(', ')
            );
        }

        $currency = app(CurrencyService::class)->defaultCode();

        $createdBy = User::query()
            ->where('user_type', 'admin')
            ->where('status', 'active')
            ->orderBy('id')
            ->value('id');

        foreach ($suppliers as $data) {
            $typeKey = $data['type_key'];
            unset($data['type_key']);

            $supplier = Supplier::withTrashed()
                ->firstOrNew(['email' => $data['email']]);

            if (! $supplier->exists) {
                $supplier->supplier_no = UniqueIdGenerator::generate(
                    table: 'suppliers',
                    column: 'supplier_no',
                    prefix: app(FinanceSettingsService::class)->prefix('supplier'),
                    length: 5,
                    strategy: UniqueIdGenerator::SEQUENCE,
                    module: 'finance',
                    key: 'suppliers.supplier_no',
                );
            }

            $supplier->fill([
                ...$data,
                'type' => $supplierTypes->get($typeKey)->key,
                'currency' => $currency,
                'status' => Supplier::STATUS_ACTIVE,
                'created_by' => $supplier->created_by ?? $createdBy,
            ])->save();

            if ($supplier->trashed()) {
                $supplier->restore();
            }
        }
    }

    private function suppliers(): array
    {
        return [
            [
                'name' => 'Deshi Craft Manufacturing Ltd',
                'type_key' => 'manufacturer',
                'contact_person' => 'Nafis Rahman',
                'phone' => '+8801700001001',
                'email' => 'accounts@deshicraft.example.com',
                'address' => 'BSCIC Industrial Estate, Tongi, Gazipur 1710',
                'tax_no' => 'BIN-000100001',
                'payment_terms_days' => 15,
                'note' => 'Home textile and lifestyle product manufacturer.',
            ],
            [
                'name' => 'Gulf Trade Wholesale LLC',
                'type_key' => 'manufacturer',
                'contact_person' => 'Samira Ahmed',
                'phone' => '+971500001002',
                'email' => 'accounts@gulftradewholesale.example.com',
                'address' => 'Jebel Ali Free Zone, Dubai, UAE',
                'tax_no' => 'TRN-100000100002',
                'payment_terms_days' => 7,
                'note' => 'Imported electronics accessories and gadget wholesaler.',
            ],
            [
                'name' => 'PackRight Packaging Supplies Ltd',
                'type_key' => 'general_vendor',
                'contact_person' => 'Sabbir Hossain',
                'phone' => '+8801700001003',
                'email' => 'billing@packright.example.com',
                'address' => 'Motijheel Commercial Area, Dhaka 1000',
                'tax_no' => 'BIN-000100003',
                'payment_terms_days' => 30,
                'note' => 'Shipping boxes, poly mailers, bubble wrap, and printed labels.',
            ],
            [
                'name' => 'Dhaka Corporate Properties',
                'type_key' => 'landlord',
                'contact_person' => 'Mahmudul Karim',
                'phone' => '+8801700001004',
                'email' => 'rent@dhakaproperties.example.com',
                'address' => 'Gulshan Avenue, Dhaka 1212',
                'tax_no' => 'TIN-000100004',
                'payment_terms_days' => 5,
                'note' => 'Office and warehouse rent and building service charges.',
            ],
            [
                'name' => 'Rahman Legal & Tax Advisory',
                'type_key' => 'professional_service',
                'contact_person' => 'Farzana Rahman',
                'phone' => '+8801700001005',
                'email' => 'finance@rahmanadvisory.example.com',
                'address' => 'Kawran Bazar, Dhaka 1215',
                'tax_no' => 'TIN-000100005',
                'payment_terms_days' => 15,
                'note' => 'Legal, tax, and regulatory consulting services.',
            ],
            [
                'name' => 'City Trade Licensing Authority',
                'type_key' => 'government_authority',
                'contact_person' => 'Accounts Desk',
                'phone' => '+8801700001006',
                'email' => 'accounts@trade-authority.example.com',
                'address' => 'Agargaon Administrative Area, Dhaka 1207',
                'payment_terms_days' => 0,
                'note' => 'Trade licence, VAT registration, and permit fees.',
            ],
            [
                'name' => 'Mehedi Hasan IT Support',
                'type_key' => 'individual_contractor',
                'contact_person' => 'Mehedi Hasan',
                'phone' => '+8801700001007',
                'email' => 'mehedi.it@example.com',
                'address' => 'Mirpur, Dhaka 1216',
                'tax_no' => 'TIN-000100007',
                'payment_terms_days' => 7,
                'note' => 'On-demand computer, network, and office IT support.',
            ],
            [
                'name' => 'SwiftDrop Courier Services',
                'type_key' => 'courier_logistics',
                'contact_person' => 'Rakib Hasan',
                'phone' => '+8801700001008',
                'email' => 'billing@swiftdrop.example.com',
                'address' => 'Tejgaon Industrial Area, Dhaka 1208',
                'tax_no' => 'BIN-000100008',
                'payment_terms_days' => 7,
                'note' => 'Doorstep parcel delivery, cash-on-delivery collection, and return pickups.',
            ],
        ];
    }
}
