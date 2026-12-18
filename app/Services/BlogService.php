<?php

namespace App\Services;

use App\Models\BlogCategory;
use App\Models\BlogComment;
use App\Models\BlogPost;
use App\Models\BlogSetting;
use App\Models\BlogTag;
use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class BlogService
{
    private const CACHE_VERSION_KEY = 'blog_public_cache_version';

    public function paginatePosts(array $filters): LengthAwarePaginator
    {
        return BlogPost::query()
            ->when((bool) ($filters['trashed'] ?? false), fn ($query) => $query->onlyTrashed())
            ->with(['author:id,name,email,photo', 'category:id,name,slug,color', 'tags:id,name,slug'])->withCount('comments')
            ->when($filters['search'] ?? null, fn ($q, $search) => $q->where(fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('excerpt', 'like', "%{$search}%")->orWhere('focus_keyword', 'like', "%{$search}%")))
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['category_id'] ?? null, fn ($q, $id) => $q->where('category_id', $id))
            ->when($filters['author_id'] ?? null, fn ($q, $id) => $q->where('author_id', $id))
            ->when(isset($filters['featured']), fn ($q) => $q->where('is_featured', (bool) $filters['featured']))
            ->when(($filters['sort'] ?? 'latest') === 'oldest', fn ($q) => $q->oldest(), fn ($q) => $q
                ->when(($filters['sort'] ?? 'latest') === 'title', fn ($q) => $q->orderBy('title'))
                ->when(($filters['sort'] ?? 'latest') === 'popular', fn ($q) => $q->orderByDesc('view_count'))
                ->when(($filters['sort'] ?? 'latest') === 'latest', fn ($q) => $q->latest()))
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function stats(): array
    {
        $counts = BlogPost::query()->selectRaw('status, COUNT(*) total')->groupBy('status')->pluck('total', 'status');

        return ['total' => $counts->sum(), 'published' => (int) ($counts['published'] ?? 0), 'draft' => (int) ($counts['draft'] ?? 0), 'review' => (int) ($counts['review'] ?? 0), 'scheduled' => (int) ($counts['scheduled'] ?? 0), 'trash' => BlogPost::onlyTrashed()->count(), 'views' => (int) BlogPost::sum('view_count'), 'pending_comments' => BlogComment::where('status', 'pending')->count()];
    }

    public function options(): array
    {
        return [
            'categories' => BlogCategory::where('is_active', true)->orderBy('sort_order')->orderBy('name')->get(['id', 'name', 'color']),
        ];
    }

    public function createPost(array $data, User $user): BlogPost
    {
        return DB::transaction(function () use ($data, $user): BlogPost {
            $data['author_id'] = $user->id;
            $slugSource = trim((string) ($data['slug'] ?? ''));
            $data['slug'] = $this->uniqueSlug(BlogPost::class, $slugSource !== '' ? $slugSource : $data['title']);
            $data = $this->preparePost($data);
            $tags = $this->resolveTagIds($data['tag_ids'] ?? [], $data['tag_names'] ?? []);
            unset($data['tag_ids'], $data['tag_names'], $data['remove_featured_image']);
            if (($data['featured_image'] ?? null) instanceof UploadedFile) {
                $data['featured_image'] = $data['featured_image']->store('uploads/blog', 'public');
            } elseif (! empty($data['featured_image_url'])) {
                $data['featured_image'] = $data['featured_image_url'];
            }
            unset($data['featured_image_url']);
            if (! empty($data['seo_image_url'])) {
                $data['seo_image'] = $data['seo_image_url'];
            }
            unset($data['seo_image_url']);
            $post = BlogPost::create($data);
            $post->tags()->sync($tags);
            $this->clearCache();

            return $this->loadPost($post);
        });
    }

    public function updatePost(BlogPost $post, array $data): BlogPost
    {
        return DB::transaction(function () use ($post, $data): BlogPost {
            unset($data['author_id']);
            $slugSource = trim((string) ($data['slug'] ?? ''));
            $data['slug'] = $this->uniqueSlug(BlogPost::class, $slugSource !== '' ? $slugSource : $post->slug, $post->id);
            $data = $this->preparePost($data, $post);
            $tags = $this->resolveTagIds($data['tag_ids'] ?? [], $data['tag_names'] ?? []);
            unset($data['tag_ids'], $data['tag_names']);
            $oldImage = $post->featured_image;
            if (($data['featured_image'] ?? null) instanceof UploadedFile) {
                $data['featured_image'] = $data['featured_image']->store('uploads/blog', 'public');
            } elseif (array_key_exists('featured_image_url', $data)) {
                $data['featured_image'] = $data['featured_image_url'] ?: null;
            } elseif ((bool) ($data['remove_featured_image'] ?? false)) {
                $data['featured_image'] = null;
            } else {
                unset($data['featured_image']);
            }
            unset($data['featured_image_url'], $data['remove_featured_image']);
            if (array_key_exists('seo_image_url', $data)) {
                $data['seo_image'] = $data['seo_image_url'] ?: null;
            }
            unset($data['seo_image_url']);
            $post->update($data);
            $post->tags()->sync($tags);
            if ($oldImage && ! filter_var($oldImage, FILTER_VALIDATE_URL) && ! str_starts_with($oldImage, '/') && $oldImage !== $post->featured_image) {
                Storage::disk('public')->delete($oldImage);
            }
            $this->clearCache();

            return $this->loadPost($post->refresh());
        });
    }

    public function deletePost(BlogPost $post): void
    {
        $post->delete();
        $this->clearCache();
    }

    public function restorePost(BlogPost $post): BlogPost
    {
        $post->restore();
        $this->clearCache();

        return $this->loadPost($post->refresh());
    }

    public function forceDeletePost(BlogPost $post): void
    {
        $image = $post->featured_image;
        $post->forceDelete();
        if ($image && ! filter_var($image, FILTER_VALIDATE_URL) && ! str_starts_with($image, '/')) {
            Storage::disk('public')->delete($image);
        }
        $this->clearCache();
    }

    public function bulkPostAction(array $payload): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $posts = BlogPost::withTrashed()->whereKey($ids)->get();
        $processed = 0;

        foreach ($posts as $post) {
            $eligible = match ($payload['action']) {
                'archive', 'trash' => ! $post->trashed(),
                'restore', 'force_delete' => $post->trashed(),
            };

            if (! $eligible) {
                continue;
            }

            match ($payload['action']) {
                'archive' => $post->forceFill(['status' => 'archived', 'scheduled_at' => null])->save(),
                'trash' => $this->deletePost($post),
                'restore' => $this->restorePost($post),
                'force_delete' => $this->forceDeletePost($post),
            };

            $processed++;
        }

        if ($payload['action'] === 'archive') {
            $this->clearCache();
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function loadPost(BlogPost $post): BlogPost
    {
        return $post->load(['author:id,name,email,photo', 'category:id,name,slug,color', 'tags:id,name,slug'])->loadCount('comments');
    }

    public function paginateTaxonomy(string $type, array $filters): LengthAwarePaginator
    {
        $model = $type === 'category' ? BlogCategory::class : BlogTag::class;

        return $model::query()->withCount('posts')->when($filters['search'] ?? null, fn ($q, $search) => $q->where('name', 'like', "%{$search}%"))->orderBy($type === 'category' ? 'sort_order' : 'name')->paginate((int) ($filters['per_page'] ?? 20));
    }

    public function saveTaxonomy(string $type, array $data, BlogCategory|BlogTag|null $model = null): BlogCategory|BlogTag
    {
        $class = $type === 'category' ? BlogCategory::class : BlogTag::class;
        if ($type === 'category' && $model && ! empty($data['parent_id'])) {
            $parentId = (int) $data['parent_id'];
            while ($parentId) {
                abort_if($parentId === $model->id, 422, 'A category cannot be moved inside one of its descendants.');
                $parentId = (int) (BlogCategory::query()->whereKey($parentId)->value('parent_id') ?? 0);
            }
        }
        $slugSource = trim((string) ($data['slug'] ?? ''));
        $data['slug'] = $this->uniqueSlug(
            $class,
            $slugSource !== '' ? $slugSource : ($model?->slug ?? $data['name']),
            $model?->id
        );
        $data['is_active'] ??= true;
        $model ? $model->update($data) : $model = $class::create($data);
        $this->clearCache();

        return $model->loadCount('posts');
    }

    public function deleteTaxonomy(BlogCategory|BlogTag $model): void
    {
        abort_if($model->posts()->exists(), 422, 'This item is used by posts and cannot be deleted. Reassign those posts first.');
        if ($model instanceof BlogCategory) {
            abort_if($model->children()->exists(), 422, 'Move or delete child categories first.');
        }
        $model->delete();
        $this->clearCache();
    }

    public function paginateComments(array $filters): LengthAwarePaginator
    {
        return BlogComment::query()->with(['post:id,title,slug', 'parent:id,name,content'])->when($filters['search'] ?? null, fn ($q, $search) => $q->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%")->orWhere('content', 'like', "%{$search}%")))->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))->when($filters['post_id'] ?? null, fn ($q, $id) => $q->where('blog_post_id', $id))->latest()->paginate((int) ($filters['per_page'] ?? 20));
    }

    public function commentStats(): array
    {
        $counts = BlogComment::query()->selectRaw('status, COUNT(*) total')->groupBy('status')->pluck('total', 'status');

        return [
            'total' => $counts->sum(),
            'pending' => (int) ($counts['pending'] ?? 0),
            'approved' => (int) ($counts['approved'] ?? 0),
            'spam' => (int) ($counts['spam'] ?? 0),
            'rejected' => (int) ($counts['rejected'] ?? 0),
        ];
    }

    public function moderateComment(BlogComment $comment, string $status, User $user): BlogComment
    {
        $comment->update(['status' => $status, 'approved_at' => $status === 'approved' ? now() : null, 'moderated_by' => $user->id]);
        $this->clearCache();

        return $comment->load('post:id,title,slug');
    }

    public function deleteComment(BlogComment $comment): void
    {
        DB::transaction(function () use ($comment): void {
            BlogComment::where('parent_id', $comment->id)->delete();
            $comment->delete();
        });
        $this->clearCache();
    }

    public function bulkCommentAction(array $payload, User $user): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $processed = 0;

        foreach ($ids as $id) {
            $comment = BlogComment::query()->find($id);
            if (! $comment) {
                continue;
            }

            if ($payload['action'] === 'moderate') {
                $this->moderateComment($comment, $payload['values']['status'], $user);
            } else {
                $this->deleteComment($comment);
            }

            $processed++;
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function authors(): Collection
    {
        return User::query()->where('status', 'active')->whereHas('blogPosts')->withCount(['blogPosts', 'blogPosts as published_posts_count' => fn ($q) => $q->where('status', 'published')])->withSum('blogPosts as total_views', 'view_count')->orderByDesc('blog_posts_count')->get(['id', 'name', 'email', 'photo', 'status']);
    }

    public function settings(): array
    {
        $defaults = ['comments_enabled' => true, 'moderate_comments' => true, 'allow_guest_comments' => true, 'rss_enabled' => true, 'show_author' => true, 'show_reading_time' => true];
        $version = (int) Cache::get(self::CACHE_VERSION_KEY, 1);

        return Cache::remember(
            "blog_public_settings:{$version}",
            now()->addHour(),
            fn (): array => [...$defaults, ...BlogSetting::query()
                ->whereIn('key', array_keys($defaults))
                ->get()
                ->mapWithKeys(fn ($setting) => [$setting->key => $setting->value])
                ->all()]
        );
    }

    public function saveSettings(array $data): array
    {
        DB::transaction(fn () => collect($data)->each(fn ($value, $key) => BlogSetting::updateOrCreate(['key' => $key], ['value' => $value])));
        $this->clearCache();

        return $this->settings();
    }

    public function publicPosts(array $filters): LengthAwarePaginator
    {
        $this->publishDueOnDemand();

        return BlogPost::query()->with(['author:id,name,photo', 'category:id,name,slug,color', 'tags:id,name,slug'])->withCount(['comments' => fn ($q) => $q->where('status', 'approved')])
            ->where('status', 'published')->whereNotNull('published_at')->where('published_at', '<=', now())
            ->when($filters['search'] ?? null, fn ($q, $search) => $q->where(fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('excerpt', 'like', "%{$search}%")))
            ->when($filters['category'] ?? null, fn ($q, $slug) => $q->whereHas('category', fn ($q) => $q->where('slug', $slug)))
            ->when($filters['tag'] ?? null, fn ($q, $slug) => $q->whereHas('tags', fn ($q) => $q->where('slug', $slug)))
            ->when(isset($filters['featured']), fn ($q) => $q->where('is_featured', (bool) $filters['featured']))
            ->when(($filters['sort'] ?? 'latest') === 'popular', fn ($q) => $q->orderByDesc('view_count')->orderByDesc('published_at'), fn ($q) => $q->orderByDesc('published_at'))
            ->paginate(min((int) ($filters['per_page'] ?? 9), 50));
    }

    /** RSS channel title and description, taken from the site name and the default SEO description. */
    public function feedChannel(): array
    {
        $siteName = data_get(site_settings('site_settings', [], null, true), 'site_name') ?: config('app.name');
        $title = trim("{$siteName} Blog");

        return [
            'title' => $title,
            'description' => data_get(site_settings('seo_settings', [], null, true), 'default_meta_description') ?: $title,
        ];
    }

    public function publicMeta(): array
    {
        $this->publishDueOnDemand();

        return [
            'settings' => $this->settings(),
            'categories' => BlogCategory::query()->where('is_active', true)->withCount(['posts' => fn ($q) => $q->where('status', 'published')->where('published_at', '<=', now())])->orderBy('sort_order')->orderBy('name')->get(['id', 'name', 'slug', 'color']),
            'tags' => BlogTag::query()->where('is_active', true)->whereHas('posts', fn ($q) => $q->where('status', 'published')->where('published_at', '<=', now()))->orderBy('name')->get(['id', 'name', 'slug']),
        ];
    }

    public function publicPost(string $slug, ?string $viewerKey = null): BlogPost
    {
        $this->publishDueOnDemand();

        $post = BlogPost::query()->with(['author:id,name,photo', 'category:id,name,slug,color', 'tags:id,name,slug'])->withCount(['comments' => fn ($q) => $q->where('status', 'approved')])->where('slug', $slug)->where('status', 'published')->where('published_at', '<=', now())->firstOrFail();
        $shouldCount = ! $viewerKey || Cache::add("blog_view:{$post->id}:{$viewerKey}", true, now()->addHours(6));
        if ($shouldCount) {
            BlogPost::whereKey($post->id)->increment('view_count');
            $post->view_count++;
        }

        return $post;
    }

    public function relatedPosts(BlogPost $post, int $limit = 3): Collection
    {
        $limit = max(1, min($limit, 6));
        $tagIds = $post->tags()->pluck('blog_tags.id');
        $baseQuery = fn () => BlogPost::query()
            ->with(['author:id,name,photo', 'category:id,name,slug,color', 'tags:id,name,slug'])
            ->withCount(['comments' => fn ($q) => $q->where('status', 'approved')])
            ->whereKeyNot($post->id)
            ->where('status', 'published')
            ->whereNotNull('published_at')
            ->where('published_at', '<=', now());

        $related = $baseQuery()
            ->where(function ($query) use ($post, $tagIds): void {
                if ($post->category_id) {
                    $query->where('category_id', $post->category_id);
                }
                if ($tagIds->isNotEmpty()) {
                    $method = $post->category_id ? 'orWhereHas' : 'whereHas';
                    $query->{$method}('tags', fn ($tagQuery) => $tagQuery->whereIn('blog_tags.id', $tagIds));
                }
            })
            ->orderByDesc('published_at')
            ->limit($limit)
            ->get();

        if ($related->count() < $limit) {
            $fallback = $baseQuery()
                ->whereNotIn('id', $related->pluck('id'))
                ->orderByDesc('published_at')
                ->limit($limit - $related->count())
                ->get();
            $related = $related->concat($fallback);
        }

        return $related->values();
    }

    public function publicComments(BlogPost $post): Collection
    {
        return BlogComment::query()->where('blog_post_id', $post->id)->where('status', 'approved')->whereNull('parent_id')->with(['replies' => fn ($q) => $q->where('status', 'approved')->oldest()])->oldest()->get();
    }

    public function submitComment(BlogPost $post, array $data, ?User $user, string $ip, ?string $agent): BlogComment
    {
        $settings = $this->settings();
        abort_unless($settings['comments_enabled'] && $post->allow_comments, 422, 'Comments are disabled for this post.');
        abort_if(! $user && ! $settings['allow_guest_comments'], 403, 'Please sign in to comment.');
        if (! empty($data['parent_id'])) {
            abort_unless(BlogComment::whereKey($data['parent_id'])->where('blog_post_id', $post->id)->whereNull('parent_id')->exists(), 422, 'Replies can only be added to a top-level comment.');
        }
        $content = strip_tags(trim($data['content']));
        abort_if($content === '', 422, 'Comment text is required.');
        $ipHash = hash('sha256', $ip.config('app.key'));
        $duplicateExists = BlogComment::query()
            ->where('blog_post_id', $post->id)
            ->where('ip_hash', $ipHash)
            ->where('content', $content)
            ->where('created_at', '>=', now()->subMinutes(2))
            ->exists();
        abort_if($duplicateExists, 422, 'This comment was already submitted.');

        $comment = BlogComment::create(['blog_post_id' => $post->id, 'parent_id' => $data['parent_id'] ?? null, 'user_id' => $user?->id, 'name' => $user?->name ?? trim($data['name']), 'email' => $user?->email ?? strtolower(trim($data['email'])), 'content' => $content, 'status' => $settings['moderate_comments'] ? 'pending' : 'approved', 'approved_at' => $settings['moderate_comments'] ? null : now(), 'ip_hash' => $ipHash, 'user_agent' => Str::limit($agent, 500, '')]);
        $this->clearCache();

        return $comment;
    }

    public function publishDue(): int
    {
        $count = BlogPost::where('status', 'scheduled')->where('scheduled_at', '<=', now())->update(['status' => 'published', 'published_at' => now()]);
        if ($count) {
            $this->clearCache();
        }

        return $count;
    }

    private function publishDueOnDemand(): void
    {
        if (Cache::add('blog_publish_due_fallback_lock', true, now()->addMinute())) {
            $this->publishDue();
        }
    }

    private function preparePost(array $data, ?BlogPost $post = null): array
    {
        $data = TimezoneDateTime::normalizeFields($data, ['scheduled_at']);
        $data['content'] = $this->sanitizeHtml($data['content']);
        $data['excerpt'] = trim($data['excerpt'] ?? '') ?: Str::limit(strip_tags($data['content']), 300);
        $data['reading_time'] = max(1, (int) ceil(str_word_count(strip_tags($data['content'])) / 220));
        $data['is_featured'] = (bool) ($data['is_featured'] ?? false);
        $data['allow_comments'] = (bool) ($data['allow_comments'] ?? true);
        $imageRemoved = (bool) ($data['remove_featured_image'] ?? false)
            || (array_key_exists('featured_image_url', $data) && ! $data['featured_image_url']);
        $hasFeatureImage = ! $imageRemoved && (
            ($data['featured_image'] ?? null) instanceof UploadedFile
            || ! empty($data['featured_image_url'])
            || (bool) $post?->featured_image
        );
        if ($imageRemoved) {
            $data['featured_image_alt'] = null;
        } elseif ($hasFeatureImage && trim((string) ($data['featured_image_alt'] ?? $post?->featured_image_alt ?? '')) === '') {
            $data['featured_image_alt'] = $data['title'];
        }
        if ($data['status'] === 'published') {
            $data['published_at'] = $post?->published_at ?? now();
        }
        if ($data['status'] !== 'scheduled') {
            $data['scheduled_at'] = null;
        }

        return $data;
    }

    private function sanitizeHtml(string $html): string
    {
        if (class_exists(\HTMLPurifier::class)) {
            static $purifier;

            if (! $purifier) {
                $config = \HTMLPurifier_Config::createDefault();
                $config->set('Cache.DefinitionImpl', null);
                $config->set('HTML.Allowed', 'p[class|style],br,h1[class|style],h2[class|style],h3[class|style],h4[class|style],h5[class|style],h6[class|style],span[class|style],strong,b,em,i,u,s,strike,sub,sup,blockquote[class|style],ul[class],ol[class],li[class],a[href|title|target|rel],code,pre[class],hr,img[src|alt|title|width|height|class|style],table[class|style],thead,tbody,tfoot,tr,th[colspan|rowspan|scope],td[colspan|rowspan],iframe[src|width|height|frameborder]');
                $config->set('HTML.SafeIframe', true);
                $config->set('URI.SafeIframeRegexp', '%^https://(www\.)?(youtube(-nocookie)?\.com/embed/|player\.vimeo\.com/video/)%');
                $config->set('URI.AllowedSchemes', ['http' => true, 'https' => true, 'mailto' => true, 'tel' => true]);
                $config->set('Attr.AllowedFrameTargets', ['_blank']);
                $config->set('CSS.AllowedProperties', ['text-align', 'direction', 'width', 'height', 'max-width', 'margin-left', 'margin-right', 'float']);
                $purifier = new \HTMLPurifier($config);
            }

            return trim($purifier->purify($html));
        }

        $html = strip_tags($html, '<p><br><h1><h2><h3><h4><h5><h6><strong><b><em><i><u><s><strike><sub><sup><blockquote><ul><ol><li><a><code><pre><hr><img><table><thead><tbody><tfoot><tr><th><td>');
        $html = preg_replace('/\s(on\w+|style)\s*=\s*(["\']).*?\2/iu', '', $html) ?? '';
        $html = preg_replace('/(href|src)\s*=\s*(["\'])\s*(javascript|data):.*?\2/iu', '$1="#"', $html) ?? '';

        return trim($html);
    }

    private function uniqueSlug(string $model, string $value, ?int $except = null): string
    {
        $base = Str::slug($value) ?: Str::random(8);
        $slug = $base;
        $suffix = 2;
        while ($model::withTrashed()->where('slug', $slug)->when($except, fn ($q) => $q->whereKeyNot($except))->exists()) {
            $slug = $base.'-'.$suffix++;
        }

        return $slug;
    }

    private function resolveTagIds(array $ids, array $names): array
    {
        $tagIds = collect($ids)->map(fn ($id) => (int) $id)->filter()->unique()->values();

        collect($names)
            ->map(fn ($name) => trim((string) $name))
            ->filter()
            ->unique(fn ($name) => Str::lower($name))
            ->each(function (string $name) use ($tagIds): void {
                $slug = Str::slug($name);
                if ($slug === '') {
                    return;
                }

                $tag = BlogTag::withTrashed()->where('slug', $slug)->first();
                if ($tag) {
                    if ($tag->trashed()) {
                        $tag->restore();
                    }
                    $tag->update(['name' => $name, 'is_active' => true]);
                } else {
                    $tag = BlogTag::create(['name' => $name, 'slug' => $slug, 'is_active' => true]);
                }

                $tagIds->push($tag->id);
            });

        return $tagIds->unique()->values()->all();
    }

    private function clearCache(): void
    {
        Cache::forever(self::CACHE_VERSION_KEY, (int) Cache::get(self::CACHE_VERSION_KEY, 1) + 1);
    }
}
