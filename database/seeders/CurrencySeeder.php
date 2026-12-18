<?php

namespace Database\Seeders;

use App\Models\Currency;
use Illuminate\Database\Seeder;

class CurrencySeeder extends Seeder
{
    public function run(): void
    {
        $currencies = [
            ['code' => 'USD', 'name' => 'US Dollar', 'symbol' => '$', 'symbol_position' => 'before', 'decimal_places' => 0, 'decimal_separator' => '.', 'thousand_separator' => ',', 'is_base' => true],
            ['code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'symbol_position' => 'before', 'decimal_places' => 0, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'EUR', 'name' => 'Euro', 'symbol' => '€', 'symbol_position' => 'after', 'decimal_places' => 2, 'decimal_separator' => ',', 'thousand_separator' => '.'],
            ['code' => 'GBP', 'name' => 'British Pound', 'symbol' => '£', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => ',', 'thousand_separator' => '.'],
            ['code' => 'AED', 'name' => 'UAE Dirham', 'symbol' => 'د.إ', 'symbol_position' => 'after', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'SAR', 'name' => 'Saudi Riyal', 'symbol' => '﷼', 'symbol_position' => 'after', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'QAR', 'name' => 'Qatari Riyal', 'symbol' => 'ر.ق', 'symbol_position' => 'after', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'KWD', 'name' => 'Kuwaiti Dinar', 'symbol' => 'د.ك', 'symbol_position' => 'after', 'decimal_places' => 3, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'OMR', 'name' => 'Omani Rial', 'symbol' => 'ر.ع.', 'symbol_position' => 'after', 'decimal_places' => 3, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'BHD', 'name' => 'Bahraini Dinar', 'symbol' => 'د.ب', 'symbol_position' => 'after', 'decimal_places' => 3, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'CAD', 'name' => 'Canadian Dollar', 'symbol' => 'C$', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'AUD', 'name' => 'Australian Dollar', 'symbol' => 'A$', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'NZD', 'name' => 'New Zealand Dollar', 'symbol' => 'NZ$', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'SGD', 'name' => 'Singapore Dollar', 'symbol' => 'S$', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'MYR', 'name' => 'Malaysian Ringgit', 'symbol' => 'RM', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'THB', 'name' => 'Thai Baht', 'symbol' => '฿', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'INR', 'name' => 'Indian Rupee', 'symbol' => '₹', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'PKR', 'name' => 'Pakistani Rupee', 'symbol' => 'Rs', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'NPR', 'name' => 'Nepalese Rupee', 'symbol' => 'रू', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'LKR', 'name' => 'Sri Lankan Rupee', 'symbol' => 'Rs', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'CNY', 'name' => 'Chinese Yuan', 'symbol' => '¥', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'JPY', 'name' => 'Japanese Yen', 'symbol' => '¥', 'symbol_position' => 'before', 'decimal_places' => 0, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'KRW', 'name' => 'South Korean Won', 'symbol' => '₩', 'symbol_position' => 'before', 'decimal_places' => 0, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'HKD', 'name' => 'Hong Kong Dollar', 'symbol' => 'HK$', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'IDR', 'name' => 'Indonesian Rupiah', 'symbol' => 'Rp', 'symbol_position' => 'before', 'decimal_places' => 0, 'decimal_separator' => ',', 'thousand_separator' => '.'],
            ['code' => 'PHP', 'name' => 'Philippine Peso', 'symbol' => '₱', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'VND', 'name' => 'Vietnamese Dong', 'symbol' => '₫', 'symbol_position' => 'after', 'decimal_places' => 0, 'decimal_separator' => ',', 'thousand_separator' => '.'],
            ['code' => 'TRY', 'name' => 'Turkish Lira', 'symbol' => '₺', 'symbol_position' => 'after', 'decimal_places' => 2, 'decimal_separator' => ',', 'thousand_separator' => '.'],
            ['code' => 'EGP', 'name' => 'Egyptian Pound', 'symbol' => 'E£', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ','],
            ['code' => 'ZAR', 'name' => 'South African Rand', 'symbol' => 'R', 'symbol_position' => 'before', 'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ' '],
        ];

        Currency::query()
            ->whereIn('code', array_column($currencies, 'code'))
            ->update(['is_base' => false]);

        foreach ($currencies as $currency) {
            Currency::query()->updateOrCreate(
                ['code' => $currency['code']],
                [
                    'name' => $currency['name'],
                    'symbol' => $currency['symbol'],
                    'symbol_position' => $currency['symbol_position'],
                    'decimal_places' => $currency['decimal_places'],
                    'decimal_separator' => $currency['decimal_separator'],
                    'thousand_separator' => $currency['thousand_separator'],
                    'is_base' => $currency['is_base'] ?? false,
                    'status' => Currency::STATUS_ACTIVE,
                ]
            );
        }
        Currency::query()->where('code', 'USD')->update(['exchange_rate' => 1]);
    }
}
