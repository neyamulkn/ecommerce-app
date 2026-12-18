<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ApiResponse;
use App\Support\TimezoneDateTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Services\ContactService;
use Modules\Conversations\Services\CrmLinkService;
use Modules\Conversations\Services\OperationalNotificationService;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ContactController extends Controller
{
    public function __construct(
        private readonly ContactService $contacts,
        private readonly CrmLinkService $crm,
        private readonly OperationalNotificationService $notifications,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $contacts = $this->contacts->list($request->only(['search', 'channel', 'account_id', 'is_blocked', 'linked', 'per_page']));

        return ApiResponse::paginated($contacts, $contacts->items());
    }

    public function show(ChannelContact $contact): JsonResponse
    {
        $contact->load([
            'account',
            'linkedUser:id,name,email',
            'crmCustomer:id,name,email,phone',
            'conversations' => fn ($query) => $query
                ->with(['assignee:id,name', 'assignedTeam:id,name'])
                ->withCount('messages')
                ->latest('last_message_at')
                ->limit(20),
        ]);

        return ApiResponse::success([
            ...$contact->toArray(),
            'crm_lead' => $this->crm->leadFor($contact),
        ]);
    }

    public function update(Request $request, ChannelContact $contact): JsonResponse
    {
        $data = $request->validate([
            'display_name' => 'nullable|string|max:190',
            'email' => 'nullable|email|max:190',
            'notes' => 'nullable|string|max:2000',
            'labels' => 'sometimes|array',
            'labels.*' => 'string|max:100',
        ]);

        return ApiResponse::success($this->contacts->update($contact, $data), 'Contact updated.');
    }

    public function block(ChannelContact $contact): JsonResponse
    {
        return ApiResponse::success($this->contacts->block($contact), 'Contact blocked.');
    }

    public function unblock(ChannelContact $contact): JsonResponse
    {
        return ApiResponse::success($this->contacts->unblock($contact), 'Contact unblocked.');
    }

    public function convertToLead(Request $request, ChannelContact $contact): JsonResponse
    {
        try {
            $lead = $this->crm->convertToLead($contact, $request->user()?->id);
            if ($lead['was_created'] ?? false) {
                $conversation = $contact->latestConversation()->first();
                if ($conversation) {
                    $this->notifications->leadCreated($conversation, $lead);
                }
            }
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($lead, 'CRM lead created.', 201);
    }

    public function linkLead(Request $request, ChannelContact $contact): JsonResponse
    {
        $data = $request->validate(['lead_id' => 'required|integer']);

        try {
            $lead = $this->crm->linkExistingLead($contact, $data['lead_id']);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($lead, 'Linked to CRM lead.');
    }

    public function unlinkLead(ChannelContact $contact): JsonResponse
    {
        $this->crm->unlink($contact);

        return ApiResponse::success(null, 'Unlinked from CRM lead.');
    }

    public function searchLeads(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => 'required|string|min:2|max:100']);

        try {
            return ApiResponse::success($this->crm->searchLeads($data['search']));
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }
    }

    public function history(Request $request, ChannelContact $contact): JsonResponse
    {
        $messages = ConversationMessage::query()
            ->whereHas('conversation', fn ($query) => $query->where('contact_id', $contact->id))
            ->with(['media', 'sender:id,name', 'conversation:id,status'])
            ->latest('created_at')
            ->paginate(min(50, max(10, $request->integer('per_page', 30))));

        return ApiResponse::paginated($messages, $messages->items());
    }

    public function searchCustomers(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => 'required|string|min:2|max:100']);
        $term = $data['search'];
        $customers = User::query()->where('user_type', 'customer')->where(function ($query) use ($term): void {
            $query->where('name', 'like', "%{$term}%")->orWhere('email', 'like', "%{$term}%")->orWhere('phone', 'like', "%{$term}%");
        })->limit(10)->get(['id', 'name', 'email', 'phone']);

        return ApiResponse::success($customers);
    }

    public function linkCustomer(Request $request, ChannelContact $contact): JsonResponse
    {
        $data = $request->validate(['user_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where('user_type', 'customer')]]);
        $contact->update(['linked_user_id' => $data['user_id'] ?? null]);

        return ApiResponse::success($contact->load('linkedUser:id,name,email'), $data['user_id'] ? 'Customer linked.' : 'Customer unlinked.');
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = $request->only(['search', 'account_id', 'is_blocked', 'linked']);

        return response()->streamDownload(function () use ($filters): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, ['Name', 'Phone', 'Account', 'Conversations', 'Assigned Staff', 'Customer', 'CRM Lead ID', 'Labels', 'Last Message', 'Status']);
            ChannelContact::query()
                ->with(['account:id,label', 'linkedUser:id,name', 'latestConversation.assignee:id,name'])
                ->withCount('conversations')
                ->when($filters['account_id'] ?? null, fn ($query, $id) => $query->where('account_id', $id))
                ->when(array_key_exists('is_blocked', $filters) && $filters['is_blocked'] !== '', fn ($query) => $query->where('is_blocked', filter_var($filters['is_blocked'], FILTER_VALIDATE_BOOLEAN)))
                ->when(($filters['linked'] ?? null) === 'lead', fn ($query) => $query->whereNotNull('crm_lead_id'))
                ->when(($filters['linked'] ?? null) === 'customer', fn ($query) => $query->whereNotNull('linked_user_id'))
                ->when(($filters['linked'] ?? null) === 'unlinked', fn ($query) => $query->whereNull('crm_lead_id')->whereNull('linked_user_id'))
                ->search($filters['search'] ?? null)
                ->chunkById(500, function ($contacts) use ($stream): void {
                    foreach ($contacts as $contact) {
                        fputcsv($stream, array_map(\App\Support\CsvCell::safe(...), [$contact->resolved_name, $contact->phone, $contact->account?->label, $contact->conversations_count, $contact->latestConversation?->assignee?->name, $contact->linkedUser?->name, $contact->crm_lead_id, implode(', ', $contact->labels ?? []), $contact->last_message_at ? TimezoneDateTime::forDisplay($contact->last_message_at, business_timezone())->format('Y-m-d H:i:s') : null, $contact->is_blocked ? 'Blocked' : 'Active']));
                    }
                });
            fclose($stream);
        }, 'conversations-contacts-'.now()->format('Y-m-d-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
