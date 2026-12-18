<?php

namespace Modules\SupportTickets\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Models\SupportTicketReply;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SupportTicketAttachmentService
{
    public const ALLOWED_EXTENSIONS = [
        'pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt', 'csv', 'docx', 'xlsx',
    ];

    public const MAX_FILES_PER_ACTION = 5;

    private const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

    private const DOCUMENT_EXTENSIONS = ['pdf', 'txt'];

    private const PRIVATE_PREFIX = 'private:';

    public function __construct(private readonly SupportTicketSettingsService $settings) {}

    public function maxFileMb(): int
    {
        return min(50, max(1, (int) $this->settings->value('general.max_file_mb', 5)));
    }

    public function maxFileMbForExtension(string $extension): int
    {
        return $this->maxFileMb();
    }

    public function allowedExtensions(): array
    {
        return self::ALLOWED_EXTENSIONS;
    }

    /**
     * @param  array<int, UploadedFile>  $files
     * @return array<int, SupportTicketAttachment>
     */
    public function store(
        SupportTicket $ticket,
        array $files,
        User $user,
        ?SupportTicketReply $reply = null,
    ): array {
        if ($files === []) {
            return [];
        }

        $storedPaths = [];

        try {
            return DB::transaction(function () use ($ticket, $files, $user, $reply, &$storedPaths): array {
                $attachments = [];

                foreach ($files as $file) {
                    $extension = strtolower($file->getClientOriginalExtension());
                    if (! in_array($extension, $this->allowedExtensions(), true)) {
                        throw new RuntimeException('The uploaded file type is not allowed.');
                    }
                    if ($file->getSize() > $this->maxFileMbForExtension($extension) * 1024 * 1024) {
                        throw new RuntimeException('The uploaded file exceeds the configured size limit.');
                    }

                    $path = Storage::disk('local')->putFileAs(
                        "support-tickets/{$ticket->id}",
                        $file,
                        Str::uuid().'.'.$extension,
                    );
                    if (! $path) {
                        throw new RuntimeException('The attachment could not be stored.');
                    }
                    $storedPaths[] = $path;

                    $attachments[] = SupportTicketAttachment::create([
                        'ticket_id' => $ticket->id,
                        'reply_id' => $reply?->id,
                        'file_name' => $this->safeOriginalName($file),
                        'file_path' => self::PRIVATE_PREFIX.$path,
                        'file_type' => $file->getMimeType() ?: 'application/octet-stream',
                        'file_size' => $file->getSize(),
                        'uploaded_by' => $user->id,
                    ]);
                }

                return $attachments;
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($storedPaths);
            throw $exception;
        }
    }

    public function download(SupportTicketAttachment $attachment): StreamedResponse
    {
        $path = $this->privatePath($attachment);
        abort_unless($path && Storage::disk('local')->exists($path), 404, 'Attachment not found.');

        return Storage::disk('local')->download(
            $path,
            $attachment->file_name,
            [
                'Content-Type' => $attachment->file_type ?: 'application/octet-stream',
                'Cache-Control' => 'private, no-store, max-age=0',
                'X-Content-Type-Options' => 'nosniff',
            ],
        );
    }

    public function delete(SupportTicketAttachment $attachment): void
    {
        $path = $this->privatePath($attachment);
        if ($path) {
            Storage::disk('local')->delete($path);
        }

        $attachment->delete();
    }

    public function isPrivate(SupportTicketAttachment $attachment): bool
    {
        return str_starts_with($attachment->file_path, self::PRIVATE_PREFIX);
    }

    private function privatePath(SupportTicketAttachment $attachment): ?string
    {
        if (! $this->isPrivate($attachment)) {
            return null;
        }

        $path = substr($attachment->file_path, strlen(self::PRIVATE_PREFIX));

        return $path !== '' && ! str_contains($path, '..') ? $path : null;
    }

    private function safeOriginalName(UploadedFile $file): string
    {
        $name = basename(str_replace('\\', '/', $file->getClientOriginalName()));
        $name = preg_replace('/[\x00-\x1F\x7F]+/u', '', $name) ?: 'attachment';

        return Str::limit($name, 180, '');
    }
}
