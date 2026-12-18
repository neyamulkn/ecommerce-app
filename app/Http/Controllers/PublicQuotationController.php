<?php

namespace App\Http\Controllers;

use App\Http\Requests\CustomerQuotationDecisionRequest;
use App\Models\Quotation;
use App\Services\Quotation\QuotationManager;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;
use Spatie\LaravelPdf\Facades\Pdf;

class PublicQuotationController extends Controller
{
    public function __construct(private readonly QuotationManager $manager) {}

    public function show(Request $request, Quotation $quotation): View
    {
        $this->manager->expireDueQuotations();
        $quotation->refresh()->load('items');
        $this->manager->recordPublicView($quotation, $this->requestContext($request));
        $latestRevision = $quotation->status === 'superseded' ? $this->latestRevision($quotation) : null;

        return view('quotations.public-review', [
            'quotation' => app(\App\Services\DocumentCurrencyService::class)->forDisplay($quotation),
            'acceptUrl' => $this->decisionUrl($quotation, 'accepted'),
            'rejectUrl' => $this->decisionUrl($quotation, 'rejected'),
            'pdfUrl' => URL::signedRoute('quotations.public.pdf', ['quotation' => $quotation->id]),
            'latestReviewUrl' => $latestRevision && $latestRevision->status !== 'draft'
                ? $this->manager->publicReviewUrl($latestRevision)
                : null,
        ]);
    }

    public function decision(
        CustomerQuotationDecisionRequest $request,
        Quotation $quotation,
        string $decision,
    ): RedirectResponse {
        abort_unless(in_array($decision, ['accepted', 'rejected'], true), 404);
        $reviewUrl = $this->manager->publicReviewUrl($quotation);

        try {
            $this->manager->recordCustomerDecision(
                $quotation,
                $decision,
                $request->validated('comment'),
                $this->requestContext($request),
            );
        } catch (ValidationException $exception) {
            return redirect($reviewUrl)->withErrors($exception->errors());
        }

        return redirect($reviewUrl)->with('quotation_decision', $decision);
    }

    public function pdf(Quotation $quotation)
    {
        return Pdf::view('pdf.quotation', [
            'quotation' => $quotation->load('items'),
        ])->driver('dompdf')->name($quotation->quotation_no.'.pdf');
    }

    private function decisionUrl(Quotation $quotation, string $decision): string
    {
        return URL::signedRoute('quotations.public.decision', [
            'quotation' => $quotation->id,
            'decision' => $decision,
        ]);
    }

    private function requestContext(Request $request): array
    {
        return [
            'ip_hash' => hash_hmac('sha256', (string) $request->ip(), (string) config('app.key')),
            'user_agent' => str($request->userAgent())->limit(255)->toString(),
        ];
    }

    private function latestRevision(Quotation $quotation): ?Quotation
    {
        $rootId = $quotation->root_quotation_id ?: $quotation->id;

        return Quotation::query()
            ->where(fn ($query) => $query->whereKey($rootId)->orWhere('root_quotation_id', $rootId))
            ->latest('revision_no')
            ->first();
    }
}
