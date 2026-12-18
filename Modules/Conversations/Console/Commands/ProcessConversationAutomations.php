<?php

namespace Modules\Conversations\Console\Commands;

use Illuminate\Console\Command;
use Modules\Conversations\Services\AutomationService;

class ProcessConversationAutomations extends Command
{
    protected $signature = 'conversations:process-automations';

    protected $description = 'Process scheduled escalations and conversation lifecycle rules';

    public function handle(AutomationService $automations): int
    {
        $count = $automations->runScheduled();
        $this->info("Processed {$count} conversation automation action(s).");

        return self::SUCCESS;
    }
}
