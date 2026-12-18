<?php

return [
    'general' => [
        'enabled' => true,
        'default_language' => 'en',
        'business_hours_enabled' => false,
        'business_hours_start' => '09:00',
        'business_hours_end' => '18:00',
    ],
    'inbox' => [
        'auto_create_contact' => true,
        'auto_create_conversation' => true,
        'auto_mark_read' => true,
        'reopen_closed_conversation' => true,
        // Messenger and Instagram only: reply for up to 7 days past the
        // 24-hour window by tagging the message as sent by a human agent.
        'use_human_agent_tag' => true,
        'sync_contact_profile' => true,
        'send_read_receipts' => true,
        'send_typing_indicator' => true,
        // Messenger/Instagram only: when another connected app (a bot, or the
        // Meta inbox) holds the thread, claim it before an agent replies.
        'take_thread_control' => false,
        // Instagram only: turn a comment on a post into a conversation.
        'capture_instagram_comments' => true,
        'close_after_days' => 30,
    ],
    'assignment' => [
        'default_team_id' => null,
        'mode' => 'manual',
    ],
    'crm' => [
        'enabled' => false,
        'auto_create_lead' => false,
        'manual_convert' => true,
        'duplicate_check' => true,
        // Blank means the lead source follows the channel the contact wrote in on.
        'default_lead_source' => '',
        'default_lead_status' => 'new',
        'default_pipeline_id' => null,
        'default_stage_id' => null,
        'assign_to_conversation_staff' => true,
        'save_first_message_as_note' => true,
    ],
    'security' => [
        'retry_failed_webhooks' => true,
        'webhook_max_attempts' => 5,
        'rate_limit_per_minute' => 120,
        'webhook_verify_token' => '',
    ],
    // The Meta app behind "Connect with Facebook". The secret is stored
    // encrypted and never sent back to the browser.
    'meta_app' => [
        'app_id' => '',
        'config_id' => '',
        // WhatsApp needs its own Embedded Signup configuration; the general
        // one cannot share WhatsApp accounts.
        'whatsapp_config_id' => '',
        'app_secret' => '',
    ],
];
