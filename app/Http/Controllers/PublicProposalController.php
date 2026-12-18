<?php

namespace App\Http\Controllers;

use App\Http\Requests\CustomerProposalDecisionRequest;
use App\Models\Proposal;
use App\Services\Proposal\ProposalManager;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;
use Spatie\LaravelPdf\Facades\Pdf;

class PublicProposalController extends Controller
{
    public function __construct(private readonly ProposalManager $manager) {}

    public function show(Request $request, Proposal $proposal): View
    {
        $this->manager->expireDueProposals();
        $proposal->refresh()->load('items');
        $this->manager->recordPublicView($proposal, $this->requestContext($request));
        $latest = $proposal->status === 'superseded' ? $this->latestRevision($proposal) : null;

        return view('proposals.public-review', [
            'proposal' => app(\App\Services\DocumentCurrencyService::class)->forDisplay($proposal),
            'acceptUrl' => $this->decisionUrl($proposal, 'accepted'),
            'rejectUrl' => $this->decisionUrl($proposal, 'rejected'),
            'pdfUrl' => URL::signedRoute('proposals.public.pdf', ['proposal' => $proposal->id]),
            'latestReviewUrl' => $latest && $latest->id !== $proposal->id && $latest->status !== 'draft'
                ? $this->manager->publicReviewUrl($latest) : null,
        ]);
    }

    public function decision(CustomerProposalDecisionRequest $request, Proposal $proposal, string $decision): RedirectResponse
    {
        abort_unless(in_array($decision, ['accepted', 'rejected'], true), 404);
        $reviewUrl = $this->manager->publicReviewUrl($proposal);
        try {
            $this->manager->recordCustomerDecision($proposal, $decision, $request->validated('comment'), $this->requestContext($request));
        } catch (ValidationException $exception) {
            return redirect($reviewUrl)->withErrors($exception->errors());
        }

        return redirect($reviewUrl)->with('proposal_decision', $decision);
    }

    public function pdf(Proposal $proposal)
    {
        return Pdf::view('pdf.proposal', ['proposal' => $proposal->load('items')])
            ->driver('dompdf')->name($proposal->proposal_no.'.pdf');
    }

    private function decisionUrl(Proposal $proposal, string $decision): string
    {
        return URL::signedRoute('proposals.public.decision', ['proposal' => $proposal->id, 'decision' => $decision]);
    }

    private function requestContext(Request $request): array
    {
        return ['ip_hash' => hash_hmac('sha256', (string) $request->ip(), (string) config('app.key')),
            'user_agent' => str($request->userAgent())->limit(255)->toString()];
    }

    private function latestRevision(Proposal $proposal): ?Proposal
    {
        $rootId = $proposal->root_proposal_id ?: $proposal->id;

        return Proposal::query()->where(fn ($query) => $query->whereKey($rootId)->orWhere('root_proposal_id', $rootId))
            ->latest('revision_no')->first();
    }
}
