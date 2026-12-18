<?php

namespace Modules\TaskManagement\Database\Seeders;

use App\Models\SettingOption;
use Illuminate\Database\Seeder;

class DefaultSettingSeeder extends Seeder
{
    public function run(): void
    {
        $defaultSettingOptions = [
            'task_statuses' => [
                ['key' => 'todo', 'name' => 'To Do', 'color' => '#0ea5e9', 'is_default' => true, 'is_system' => true],
                ['key' => 'pending', 'name' => 'Pending', 'color' => '#0ea5e9'],
                ['key' => 'in_progress', 'name' => 'In Progress', 'color' => '#2563eb'],
                ['key' => 'review', 'name' => 'Review', 'color' => '#7c3aed'],
                ['key' => 'completed', 'name' => 'Completed', 'color' => '#059669', 'is_system' => true],
                ['key' => 'blocked', 'name' => 'Blocked', 'color' => '#dc2626', 'is_system' => true],
                ['key' => 'cancelled', 'name' => 'Cancelled', 'color' => '#64748b', 'is_system' => true],
            ],
            'tags' => [
                ['key' => 'packing', 'name' => 'Packing', 'color' => '#0f766e'],
                ['key' => 'returns', 'name' => 'Returns', 'color' => '#7c3aed'],
                ['key' => 'delivery', 'name' => 'Delivery', 'color' => '#ea580c'],
                ['key' => 'payment', 'name' => 'Payment', 'color' => '#16a34a'],
                ['key' => 'client_pending', 'name' => 'Client Pending', 'color' => '#dc2626'],
                ['key' => 'documents', 'name' => 'Documents', 'color' => '#0891b2'],
                ['key' => 'urgent', 'name' => 'Urgent', 'color' => '#e11d48'],
                ['key' => 'stock', 'name' => 'Stock', 'color' => '#4f46e5'],
                ['key' => 'quality_check', 'name' => 'Quality Check', 'color' => '#9333ea'],
                ['key' => 'follow_up', 'name' => 'Follow-up', 'color' => '#ca8a04'],
            ],
        ];

        foreach ($defaultSettingOptions as $group => $options) {
            foreach (array_values($options) as $index => $option) {
                SettingOption::query()->updateOrCreate(
                    [
                        'module' => 'task_management',
                        'group' => $group,
                        'key' => $option['key'],
                    ],
                    [
                        'name' => $option['name'],
                        'color' => $option['color'] ?? '#64748b',
                        'is_default' => $option['is_default'] ?? false,
                        'is_system' => $option['is_system'] ?? false,
                        'is_active' => $option['is_active'] ?? true,
                        'sort_order' => $option['sort_order'] ?? $index + 1,
                        'metadata' => $option['metadata'] ?? null,
                    ]
                );
            }
        }
    }
}
