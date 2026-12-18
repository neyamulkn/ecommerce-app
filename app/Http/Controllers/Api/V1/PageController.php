<?php

namespace App\Http\Controllers\Api\V1;
use App\Http\Controllers\Controller;

use App\Models\Page;
use App\Models\PageTranslation;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;

class PageController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        $pages = Page::all();

        return response()->json(['pages' => $pages]);
    }

    public function create(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'slug' => 'nullable|string|max:255',
            'type' => 'nullable|string|max:255',
            'display_type' => 'nullable|string|max:255',
            'template' => 'nullable|string|max:255',
            'module_type' => 'nullable|string|max:255',
            'redirect_url' => 'nullable|url|max:255',
            'is_home' => 'nullable|boolean',
            'translations' => 'nullable|array',
            'translations.*.locale' => 'nullable|string|max:10',
            'translations.*.title' => 'nullable|string|max:255',
            'translations.*.content' => 'nullable|string',
            'translations.*.seo_slug' => 'nullable|string|max:255',
            'translations.*.meta_title' => 'nullable|string|max:255',
            'translations.*.meta_description' => 'nullable|string',
            'translations.*.meta_keywords' => 'nullable|string',
            'translations.*.meta_image' => 'nullable|string|max:255',
        ]);

        $page = DB::transaction(function () use ($request) {
            $page = Page::create([
                'name' => $request->name,
                'slug' => $request->slug ? createSlug('pages', $request->slug) : createSlug('pages', $request->name),
                'type' => $request->type ?: 'custom',
                'display_type' => $request->display_type ?: 'static',
                'template' => $request->template,
                'module_type' => $request->display_type === 'module' ? $request->module_type : null,
                'redirect_url' => $request->display_type === 'redirect' ? $request->redirect_url : null,
                'published_at' => $request->published_at,
                'status' => $request->status ?? 1,
            ]);


            foreach ($request->translations as $translation) {
                PageTranslation::create([
                    'page_id' => $page->id,
                    'locale' => defaultLang(),
                    'title' => $translation['title'] ?? $request->name,
                    'content' => $translation['content'] ?? null,
                    'seo_slug' => $translation['seo_slug'] ?? null,
                    'meta_title' => $translation['meta_title'] ?? null,
                    'meta_description' => $translation['meta_description'] ?? null,
                    'meta_keywords' => $translation['meta_keywords'] ?? null,
                    'meta_image' => $translation['meta_image'] ?? null,
                ]);
            }

            return $page->load('translations');
        });

        return response()->json([
            'status' => true,
            'data' => $page,
            'message' => 'Page created successfully',
        ], 200);
    }

    public function edit($page_id){
        $page = Page::with('translations')->find($page_id);
        if($page){
            return response()->json(['status' => true, 'data' => $page]);
        }
        return response()->json(['status' => false, 'message' => 'Page not found.']);
    }

    public function update(Request $request, $page_id){
        $request->validate([
            'name' => 'required|string|max:255',
            'slug' => 'nullable|string|max:255',
            'type' => 'nullable|string|max:255',
            'display_type' => 'nullable|string|max:255',
            'template' => 'nullable|string|max:255',
            'module_type' => 'nullable|string|max:255',
            'redirect_url' => 'nullable|url|max:255',
            'is_home' => 'nullable|boolean',
            'published_at' => 'nullable|date',
            'status' => 'nullable|integer',
            'translations' => 'required|array|min:1',
            'translations.*.locale' => 'required|string|max:10',
            'translations.*.title' => 'required|string|max:255',
            'translations.*.content' => 'nullable|string',
            'translations.*.seo_slug' => 'nullable|string|max:255',
            'translations.*.meta_title' => 'nullable|string|max:255',
            'translations.*.meta_description' => 'nullable|string',
            'translations.*.meta_keywords' => 'nullable|string',
            'translations.*.meta_image' => 'nullable|string|max:255',
        ]);

        $page = Page::find($page_id);

        if ($page && $request->has('status') && (int) $request->input('status') !== (int) $page->status) {
            abort_unless(
                $request->user()?->hasPermission('page-status'),
                403
            );
        }
        // A module's own page (e.g. /products) is found by its slug, so renaming it would break the module route.
        if ($page && $page->is_system && $request->filled('slug') && $request->input('slug') !== $page->slug) {
            return response()->json([
                'status' => false,
                'message' => 'The slug of a page required by a module cannot be changed.',
                'errors' => ['slug' => ['The slug of a page required by a module cannot be changed.']],
            ], 422);
        }

        if($page){
            $page = DB::transaction(function () use ($request, $page) {
                $page->update([
                    'name' => $request->name,
                    'slug' => $page->is_system
                        ? $page->slug
                        : (($request->slug && $page->slug == $request->slug) ? $request->slug : createSlug('pages', $request->slug ?? $request->name)),
                    'type' => $request->type ?: 'custom',
                    'display_type' => $request->display_type ?: 'static',
                    'template' => $request->template,
                    'module_type' => $request->display_type === 'module' ? $request->module_type : null,
                    'redirect_url' => $request->display_type === 'redirect' ? $request->redirect_url : null,
                    'is_home' => $request->boolean('is_home'),
                    'status' => $request->status ?? 1,
                ]);

                $this->syncHomePage($page, $request->boolean('is_home'));

                foreach ($request->translations as $translation) {
                    PageTranslation::updateOrCreate(
                        [
                            'page_id' => $page->id,
                            'locale' => $translation['locale'] ?? defaultLang(),
                        ],
                        [
                            'title' => $translation['title'] ?? $request->name,
                            'content' => $translation['content'] ?? null,
                            'seo_slug' => $translation['seo_slug'] ?? null,
                            'meta_title' => $translation['meta_title'] ?? null,
                            'meta_description' => $translation['meta_description'] ?? null,
                            'meta_keywords' => $translation['meta_keywords'] ?? null,
                            'meta_image' => $translation['meta_image'] ?? null,
                        ]
                    );
                }

                return $page->load('translations');
            });

            return response()->json(['status' => true, 'data' => $page, 'message' => 'Page update success.']);
        }
        return response()->json(['status' => false, 'message' => 'Page update failed.']);
    }

    public function delete($page_id){
        $page = Page::find($page_id);
        if($page){
            if ($page->is_system) {
                return response()->json([
                    'status' => false,
                    'message' => 'This page is required by a module and cannot be deleted. Edit it or unpublish it instead.',
                ], 422);
            }

            $page->delete();
            return response()->json(['status' => true, 'message' => 'Page delete success.']);
        }
        return response()->json(['status' => false, 'message' => 'Page delete failed.']);
    }

    private function syncHomePage(Page $page, bool $isHome): void
    {
        if (!$isHome) {
            return;
        }

        Page::where('id', '!=', $page->id)->update(['is_home' => false]);
    }
}
