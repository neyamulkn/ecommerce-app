<?php

namespace Addons\GoogleSheets\Services;

use Addons\GoogleSheets\Models\GoogleSheetConnection;
use Addons\GoogleSheets\Models\GoogleSheetSubmission;
use Illuminate\Contracts\Pagination\CursorPaginator;

class GoogleSheetConnectionService
{
    public function __construct(private readonly GoogleSheetLeadSyncService $sync) {}

    public function paginate(array $filters): CursorPaginator
    {
        return GoogleSheetConnection::query()
            ->with('assignee:id,name,email')
            ->withCount([
                'submissions as failed_count' => fn ($query) => $query->where('status', GoogleSheetSubmission::STATUS_FAILED),
            ])
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where('name', 'like', "%{$search}%"))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('is_active', $status === 'active'))
            ->orderByDesc('id')
            ->cursorPaginate($this->perPage($filters));
    }

    public function submissions(array $filters): CursorPaginator
    {
        return GoogleSheetSubmission::query()
            ->with('connection:id,name')
            ->when($filters['connection_id'] ?? null, fn ($query, $id) => $query->where('google_sheet_connection_id', $id))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where('payload', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->cursorPaginate($this->perPage($filters));
    }

    public function create(array $data, ?int $userId): GoogleSheetConnection
    {
        return GoogleSheetConnection::query()->create([
            ...$data,
            'created_by' => $userId,
            'updated_by' => $userId,
        ]);
    }

    public function update(GoogleSheetConnection $connection, array $data, ?int $userId): GoogleSheetConnection
    {
        $connection->update([...$data, 'updated_by' => $userId]);

        return $connection->refresh();
    }

    public function regenerateSecret(GoogleSheetConnection $connection, ?int $userId): GoogleSheetConnection
    {
        $connection->update(['secret' => GoogleSheetConnection::newSecret(), 'updated_by' => $userId]);

        return $connection->refresh();
    }

    public function meta(): array
    {
        return [
            'lead_fields' => collect(config('google-sheets.lead_fields', []))
                ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                ->values()
                ->all(),
            'priorities' => config('google-sheets.priorities', []),
            'statuses' => GoogleSheetSubmission::STATUSES,
            'default_lead_source' => config('google-sheets.default_lead_source'),
            'crm_available' => $this->sync->crmAvailable(),
        ];
    }

    public function setup(GoogleSheetConnection $connection): array
    {
        return [
            'webhook_url' => $connection->webhookUrl(),
            'secret' => $connection->secret,
            'apps_script' => $this->appsScript($connection),
        ];
    }

    /**
     * Apps Script the admin pastes into the spreadsheet (Extensions > Apps Script).
     * It pushes each new form response, plus rows appended by other tools, to the webhook.
     */
    public function appsScript(GoogleSheetConnection $connection): string
    {
        $url = json_encode($connection->webhookUrl(), JSON_UNESCAPED_SLASHES);
        $secret = json_encode($connection->secret);
        $name = preg_replace('/\s+/', ' ', $connection->name);

        return <<<JS
        // CRM lead sync for "{$name}".
        // 1. Paste this file into Extensions > Apps Script and save.
        // 2. Run "installTrigger" once and approve the permissions.
        // 3. Run "sendHeaders" so the CRM can show your columns for field mapping.
        // 4. Optional: run "syncExistingRows" to import rows that already exist.

        const WEBHOOK_URL = {$url};
        const WEBHOOK_SECRET = {$secret};
        const SHEET_NAME = ""; // Leave empty to use the first sheet.

        function installTrigger() {
          const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
          ScriptApp.getProjectTriggers().forEach(function (trigger) {
            if (["onFormSubmitToCrm", "onEditToCrm", "syncNewRows"].indexOf(trigger.getHandlerFunction()) !== -1) {
              ScriptApp.deleteTrigger(trigger);
            }
          });
          ScriptApp.newTrigger("onFormSubmitToCrm").forSpreadsheet(spreadsheet).onFormSubmit().create();
          ScriptApp.newTrigger("onEditToCrm").forSpreadsheet(spreadsheet).onEdit().create();
          ScriptApp.newTrigger("syncNewRows").timeBased().everyMinutes(1).create();
          // Only the first install marks existing rows as synced; re-running it must not skip new rows.
          const props = PropertiesService.getScriptProperties();
          if (!props.getProperty("lastSyncedRow")) {
            props.setProperty("lastSyncedRow", String(sheet_().getLastRow()));
          }
        }

        function onFormSubmitToCrm(e) {
          const sheet = e && e.range ? e.range.getSheet() : sheet_();
          if (sheet.getSheetId() !== sheet_().getSheetId()) return;
          sendRow_(sheet, e && e.range ? e.range.getRow() : sheet.getLastRow());
        }

        // Re-sends rows that were already synced when someone corrects them (e.g. a duplicate phone).
        // New rows are left to syncNewRows so half-typed rows are not sent cell by cell.
        function onEditToCrm(e) {
          if (!e || !e.range) return;
          const sheet = e.range.getSheet();
          if (sheet.getSheetId() !== sheet_().getSheetId()) return;
          const lastSynced = Number(PropertiesService.getScriptProperties().getProperty("lastSyncedRow") || 1);
          const last = Math.min(e.range.getLastRow(), lastSynced);
          for (let row = Math.max(2, e.range.getRow()); row <= last; row++) sendRow_(sheet, row);
        }

        // Catches rows appended by website forms or integrations that do not fire onFormSubmit.
        function syncNewRows() {
          const props = PropertiesService.getScriptProperties();
          const sheet = sheet_();
          const lastRow = sheet.getLastRow();
          const from = Math.max(2, Number(props.getProperty("lastSyncedRow") || 1) + 1);
          for (let row = from; row <= lastRow; row++) sendRow_(sheet, row);
          props.setProperty("lastSyncedRow", String(lastRow));
        }

        function sendHeaders() {
          const headers = headers_(sheet_()).filter(String);
          if (!headers.length) {
            Logger.log("Row 1 is empty. Add your column names (or link the Google Form) first.");
            return;
          }
          post_({ test: true, headers: headers });
        }

        function syncExistingRows() {
          const sheet = sheet_();
          for (let row = 2; row <= sheet.getLastRow(); row++) sendRow_(sheet, row);
          PropertiesService.getScriptProperties().setProperty("lastSyncedRow", String(sheet.getLastRow()));
        }

        function sendRow_(sheet, row) {
          if (row < 2) return;
          const headers = headers_(sheet);
          if (!headers.length) return;
          const cells = sheet.getRange(row, 1, 1, headers.length).getDisplayValues()[0];
          if (cells.join("").trim() === "") return;
          const values = {};
          headers.forEach(function (header, index) {
            if (header) values[header] = cells[index];
          });
          post_({
            row_key: [sheet.getSheetId(), row, cells[0]].join(":"),
            sheet_name: sheet.getName(),
            row_number: row,
            values: values,
          });
        }

        function headers_(sheet) {
          if (sheet.getLastColumn() < 1) return [];
          return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(function (header) {
            return String(header).trim();
          });
        }

        function sheet_() {
          const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
          return (SHEET_NAME && spreadsheet.getSheetByName(SHEET_NAME)) || spreadsheet.getSheets()[0];
        }

        function post_(payload) {
          const response = UrlFetchApp.fetch(WEBHOOK_URL, {
            method: "post",
            contentType: "application/json",
            headers: { "X-Webhook-Secret": WEBHOOK_SECRET, Accept: "application/json" },
            payload: JSON.stringify(payload),
            muteHttpExceptions: true,
          });
          Logger.log(response.getResponseCode() + " " + response.getContentText());
          return response;
        }
        JS;
    }

    private function perPage(array $filters): int
    {
        return min(50, max(5, (int) ($filters['per_page'] ?? 20)));
    }
}
