<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Modules\HRM\Http\Requests\StoreEmployeeDocumentRequest;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\EmployeeDocument;

class EmployeeDocumentController extends Controller
{
    public function store(StoreEmployeeDocumentRequest $request, Employee $employee): JsonResponse
    {
        $data = $request->validated();

        $document = $employee->documents()->create([
            'type' => $data['type'],
            'title' => $data['title'],
            'file_path' => $request->file('file')->store('uploads/hrm/documents', 'public'),
            'expiry_date' => $data['expiry_date'] ?? null,
            'uploaded_by' => $request->user()?->id,
        ]);

        return ApiResponse::success($document->load('uploadedBy:id,name'), 'Document uploaded.', 201);
    }

    public function destroy(Employee $employee, EmployeeDocument $document): JsonResponse
    {
        abort_if($document->employee_id !== $employee->id, 404);

        Storage::disk('public')->delete($document->file_path);
        $document->delete();

        return ApiResponse::success(null, 'Document removed.');
    }
}
