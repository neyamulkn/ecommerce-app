<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SiteSection;
use Illuminate\Http\Request;

class SiteSectionController extends Controller
{
    // Get header or footer
    public function show($type)
    {
        $section = SiteSection::where('type', $type)->first();
        return response()->json($section);
    }

    // Update header or footer
    public function update(Request $request, $type)
    {
        $section = SiteSection::firstOrCreate(['type' => $type]);
        $section->content = $request->input('content', []);
        $section->save();
        return response()->json($section);
    }
}
