<?php

namespace App\Console\Commands;

use App\Services\Proposal\ProposalManager;
use Illuminate\Console\Command;

class ExpireProposalsCommand extends Command
{
    protected $signature = 'proposals:expire';

    protected $description = 'Mark sent proposals as expired after their validity date';

    public function handle(ProposalManager $manager): int
    {
        $this->info('Expired '.$manager->expireDueProposals().' proposal(s).');

        return self::SUCCESS;
    }
}
