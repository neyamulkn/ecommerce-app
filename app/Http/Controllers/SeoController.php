<?php

namespace App\Http\Controllers;

use App\Models\Page;
use App\Models\SeoSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class SeoController extends Controller
{
    public function index(Request $request)
    {
        $language = $request->get('language', 'en');
        $seoSettings = SeoSetting::where('language', $language)->get();
        return response()->json($seoSettings);
    }

    public function show($page, Request $request)
    {
        $language = $request->get('language', 'en');
        $seoSetting = SeoSetting::where('page', $page)->where('language', $language)->first();

        if (!$seoSetting) {
            return response()->json(['message' => 'SEO setting not found'], 404);
        }

        return response()->json($seoSetting);
    }

    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'page' => 'required|string',
            'language' => 'required|string|size:2',
            'title' => 'nullable|string|max:255',
            'description' => 'nullable|string|max:500',
            'keywords' => 'nullable|string|max:255',
            'og_title' => 'nullable|string|max:255',
            'og_description' => 'nullable|string|max:500',
            'og_image' => 'nullable|string|url',
            'twitter_title' => 'nullable|string|max:255',
            'twitter_description' => 'nullable|string|max:500',
            'twitter_image' => 'nullable|string|url',
            'canonical_url' => 'nullable|string|url',
            'robots' => 'nullable|string|max:255',
            'structured_data' => 'nullable|json',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 422);
        }

        $seoSetting = SeoSetting::updateOrCreate(
            ['page' => $request->page, 'language' => $request->language],
            $request->only([
                'title', 'description', 'keywords', 'og_title', 'og_description',
                'og_image', 'twitter_title', 'twitter_description', 'twitter_image',
                'canonical_url', 'robots', 'structured_data'
            ])
        );

        return response()->json($seoSetting, 201);
    }

    public function update(Request $request, $page)
    {
        $language = $request->get('language', 'en');
        $seoSetting = SeoSetting::where('page', $page)->where('language', $language)->first();

        if (!$seoSetting) {
            return response()->json(['message' => 'SEO setting not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'title' => 'nullable|string|max:255',
            'description' => 'nullable|string|max:500',
            'keywords' => 'nullable|string|max:255',
            'og_title' => 'nullable|string|max:255',
            'og_description' => 'nullable|string|max:500',
            'og_image' => 'nullable|string|url',
            'twitter_title' => 'nullable|string|max:255',
            'twitter_description' => 'nullable|string|max:500',
            'twitter_image' => 'nullable|string|url',
            'canonical_url' => 'nullable|string|url',
            'robots' => 'nullable|string|max:255',
            'structured_data' => 'nullable|json',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 422);
        }

        $seoSetting->update($request->only([
            'title', 'description', 'keywords', 'og_title', 'og_description',
            'og_image', 'twitter_title', 'twitter_description', 'twitter_image',
            'canonical_url', 'robots', 'structured_data'
        ]));

        return response()->json($seoSetting);
    }

    public function destroy($page, Request $request)
    {
        $language = $request->get('language', 'en');
        $seoSetting = SeoSetting::where('page', $page)->where('language', $language)->first();

        if (!$seoSetting) {
            return response()->json(['message' => 'SEO setting not found'], 404);
        }

        $seoSetting->delete();

        return response()->json(['message' => 'SEO setting deleted']);
    }

    public function getLanguages()
    {
        $languages = SeoSetting::distinct('language')->pluck('language');
        return response()->json($languages);
    }

    public function getPages()
    {
        $pages = Page::where('status', 1)->pluck('slug', 'name');
        return response()->json($pages);
    }
}
