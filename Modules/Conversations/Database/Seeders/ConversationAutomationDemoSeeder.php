<?php

namespace Modules\Conversations\Database\Seeders;

use Illuminate\Database\Seeder;
use Modules\Conversations\Models\ConversationAutomation;

class ConversationAutomationDemoSeeder extends Seeder
{
    public function run(): void
    {
        foreach ($this->rules() as $rule) {
            ConversationAutomation::firstOrCreate(['name' => $rule['name']], $rule);
        }
    }

    private function rules(): array
    {
        return [
            [
                'name' => '[Demo] Business-hours welcome',
                'trigger' => 'inside_business_hours',
                'conditions' => ['once_per_conversation' => true, 'cooldown_minutes' => 0],
                'actions' => ['auto_reply' => 'Welcome! Thanks for contacting us. A team member will assist you shortly.', 'stop_after_match' => false],
                'priority' => 10,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] After-hours away message',
                'trigger' => 'outside_business_hours',
                'conditions' => ['once_per_conversation' => false, 'cooldown_minutes' => 720],
                'actions' => ['auto_reply' => 'Thanks for contacting us. We are currently closed and will reply during business hours.', 'stop_after_match' => false],
                'priority' => 20,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Return policy reply',
                'trigger' => 'keyword_match',
                'conditions' => ['keyword' => 'return', 'once_per_conversation' => false, 'cooldown_minutes' => 60],
                'actions' => ['label' => 'Return Inquiry', 'auto_reply' => 'For returns or exchanges, please send your order number, a photo of the item, and the reason for return. Items can be returned within 7 days of delivery.', 'stop_after_match' => true],
                'priority' => 30,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Payment instructions reply',
                'trigger' => 'keyword_match',
                'conditions' => ['keyword' => 'payment', 'once_per_conversation' => false, 'cooldown_minutes' => 60],
                'actions' => ['label' => 'Payment Query', 'auto_reply' => 'Please share your order number. Our team will provide the correct payment link or bank details.', 'stop_after_match' => true],
                'priority' => 40,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Remind staff after 10 minutes',
                'trigger' => 'staff_response_overdue',
                'conditions' => ['minutes' => 10],
                'actions' => ['notify_staff' => true],
                'priority' => 50,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Notify manager after 30 minutes',
                'trigger' => 'staff_response_overdue',
                'conditions' => ['minutes' => 30],
                'actions' => ['notify_manager' => true],
                'priority' => 60,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Escalate after 60 minutes',
                'trigger' => 'staff_response_overdue',
                'conditions' => ['minutes' => 60],
                'actions' => ['reassign' => true, 'priority' => 'urgent'],
                'priority' => 70,
                'is_active' => false,
            ],
            [
                'name' => '[Demo] Close inactive conversations',
                'trigger' => 'conversation_inactive',
                'conditions' => ['days' => 7],
                'actions' => ['conversation_status' => 'closed'],
                'priority' => 80,
                'is_active' => false,
            ],
        ];
    }
}
