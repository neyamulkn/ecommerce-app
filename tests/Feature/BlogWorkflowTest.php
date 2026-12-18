<?php

namespace Tests\Feature;

use App\Models\BlogPost;
use App\Models\Role;
use App\Models\User;
use App\Services\BlogService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BlogWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_manage_settings_and_publish_with_automatic_author_and_stable_slug(): void
    {
        $admin = $this->superAdmin();
        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/admin/blog/settings', $this->settings([
            'rss_enabled' => false,
        ]))
            ->assertOk()
            ->assertJsonPath('data.rss_enabled', false);

        $categoryId = $this->postJson('/api/v1/admin/blog/categories', [
            'name' => 'Travel Tips',
            'description' => 'Practical travel guidance.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.slug', 'travel-tips')
            ->json('data.id');

        $firstPostId = $this->postJson('/api/v1/admin/blog/posts', [
            'title' => 'First Travel Guide',
            'content' => '<p>Useful travel planning guidance for every reader.</p>',
            'category_id' => $categoryId,
            'status' => 'published',
            'allow_comments' => true,
        ])
            ->assertCreated()
            ->assertJsonPath('data.slug', 'first-travel-guide')
            ->assertJsonPath('data.author.id', $admin->id)
            ->json('data.id');

        $this->postJson('/api/v1/admin/blog/posts', [
            'title' => 'Second Travel Guide',
            'content' => '<p>Another useful article for testing public pagination.</p>',
            'status' => 'published',
        ])->assertCreated();

        $this->getJson('/api/v1/blog/posts?per_page=1')
            ->assertOk()
            ->assertJsonPath('data.meta.per_page', 1)
            ->assertJsonCount(1, 'data.items');

        $this->get('/api/v1/blog/feed')->assertNotFound();

        $this->putJson("/api/v1/admin/blog/posts/{$firstPostId}", [
            'title' => 'Updated First Travel Guide',
            'content' => '<p>The updated article keeps its original public URL.</p>',
            'category_id' => $categoryId,
            'status' => 'published',
        ])
            ->assertOk()
            ->assertJsonPath('data.slug', 'first-travel-guide')
            ->assertJsonPath('data.author.id', $admin->id);
    }

    public function test_authenticated_customer_can_comment_when_guest_comments_are_disabled(): void
    {
        $author = User::factory()->create();
        app(BlogService::class)->saveSettings($this->settings([
            'allow_guest_comments' => false,
            'moderate_comments' => true,
        ]));

        $post = BlogPost::create([
            'author_id' => $author->id,
            'title' => 'Comment Ready Article',
            'slug' => 'comment-ready-article',
            'content' => '<p>Readers can discuss this article.</p>',
            'status' => 'published',
            'allow_comments' => true,
            'published_at' => now(),
        ]);

        $this->postJson("/api/v1/blog/posts/{$post->slug}/comments", [
            'name' => 'Guest Reader',
            'email' => 'guest@example.com',
            'content' => 'A guest should not be able to submit this.',
            'website' => '',
        ])->assertForbidden();

        $customer = User::factory()->create(['user_type' => 'customer']);
        Sanctum::actingAs($customer);

        $this->postJson("/api/v1/blog/posts/{$post->slug}/comments", [
            'content' => 'This authenticated comment should enter moderation.',
            'website' => '',
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', $customer->name);

        $this->assertDatabaseHas('blog_comments', [
            'blog_post_id' => $post->id,
            'user_id' => $customer->id,
            'email' => $customer->email,
            'status' => 'pending',
        ]);
    }

    public function test_due_scheduled_posts_are_published(): void
    {
        $author = User::factory()->create();
        $post = BlogPost::create([
            'author_id' => $author->id,
            'title' => 'Scheduled Article',
            'slug' => 'scheduled-article',
            'content' => '<p>This article is ready for its scheduled release.</p>',
            'status' => 'scheduled',
            'scheduled_at' => now()->subMinute(),
        ]);

        $this->assertSame(1, app(BlogService::class)->publishDue());

        $post->refresh();
        $this->assertSame('published', $post->status);
        $this->assertNotNull($post->published_at);
    }

    public function test_public_blog_request_publishes_due_posts_when_scheduler_is_unavailable(): void
    {
        $author = User::factory()->create();
        $post = BlogPost::create([
            'author_id' => $author->id,
            'title' => 'Fallback Scheduled Article',
            'slug' => 'fallback-scheduled-article',
            'content' => '<p>This article uses the request fallback.</p>',
            'status' => 'scheduled',
            'scheduled_at' => now()->subMinute(),
        ]);
        Cache::forget('blog_publish_due_fallback_lock');

        $this->getJson('/api/v1/blog/posts?per_page=9')
            ->assertOk()
            ->assertJsonFragment(['slug' => 'fallback-scheduled-article']);

        $this->assertSame('published', $post->fresh()->status);
    }

    public function test_production_guards_deduplicate_views_and_comments_and_supply_image_alt_text(): void
    {
        $author = User::factory()->create();
        $blogs = app(BlogService::class);
        $post = $blogs->createPost([
            'title' => 'Production Ready Guide',
            'content' => '<p>A practical guide with a feature image.</p>',
            'featured_image_url' => 'https://example.com/travel-guide.webp',
            'status' => 'published',
            'allow_comments' => true,
        ], $author);

        $this->assertSame('Production Ready Guide', $post->featured_image_alt);

        $viewerKey = 'unique-production-readiness-viewer';
        $blogs->publicPost($post->slug, $viewerKey);
        $blogs->publicPost($post->slug, $viewerKey);
        $this->assertSame(1, $post->fresh()->view_count);

        $comment = [
            'name' => 'Travel Reader',
            'email' => 'reader@example.com',
            'content' => 'This is a useful production readiness guide.',
        ];
        $blogs->submitComment($post, $comment, null, '127.0.0.25', 'BlogWorkflowTest');

        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        $this->expectExceptionMessage('This comment was already submitted.');
        $blogs->submitComment($post, $comment, null, '127.0.0.25', 'BlogWorkflowTest');
    }

    private function settings(array $overrides = []): array
    {
        return [...[
            'comments_enabled' => true,
            'moderate_comments' => true,
            'allow_guest_comments' => true,
            'rss_enabled' => true,
            'show_author' => true,
            'show_reading_time' => true,
        ], ...$overrides];
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        $user->roles()->attach($role);

        return $user;
    }
}
