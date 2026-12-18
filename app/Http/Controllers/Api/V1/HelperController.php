<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StatusChangeRequest;
use App\Models\Language;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class HelperController extends Controller
{
    // Update only RTL status
    public function statusChange(StatusChangeRequest $request): JsonResponse
    {
        $data = $request->validated();
        $table = $data['table'];
        $id = (int) $data['id'];
        $status = (bool) $data['status'];

        if (! DB::table($table)->where('id', $id)->exists()) {
            return response()->json([
                'status' => false,
                'message' => 'Record not found.',
            ], 404);
        }

        if (
            $table === 'languages'
            && ! $status
            && Language::query()->whereKey($id)->where('is_default', true)->exists()
        ) {
            return response()->json([
                'status' => false,
                'message' => 'The default language must remain active. Set another language as default first.',
            ], 422);
        }

        DB::table($table)->where('id', $id)->update(['status' => $status]);

        return response()->json([
            'status' => true,
            'message' => 'Status updated successfully.',
        ]);
    }
}
