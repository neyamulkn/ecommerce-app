<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\V1\AdminReviewController;
use App\Models\Review;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Route;
use Modules\Ecommerce\Models\EcommerceProduct;
use Tests\TestCase;

/** A customer's review waits for approval, then shows on the product page with the team's reply; rejecting hides it. */
class ReviewModerationTest extends TestCase
{
    use RefreshDatabase;

    private const PUBLIC_URL = '/api/v1/reviews/product/linen-throw-blanket';

    protected function setUp(): void
    {
        parent::setUp();

        config(['reviews.auto_approve' => false]);
        Artisan::call('migrate', ['--path' => 'Modules/Ecommerce/Database/Migrations', '--realpath' => false]);

        // The admin controller without the permission middleware: these tests are about the moderation flow.
        Route::middleware('api')->prefix('api/v1/test/reviews')->group(function (): void {
            Route::get('/', [AdminReviewController::class, 'index']);
            Route::get('/{review}', [AdminReviewController::class, 'show']);
            Route::patch('/{review}/status', [AdminReviewController::class, 'status']);
            Route::put('/{review}/reply', [AdminReviewController::class, 'reply']);
        });

        EcommerceProduct::query()->create(['title' => 'Linen Throw Blanket', 'slug' => 'linen-throw-blanket', 'short_description' => 'Linen Throw Blanket', 'regular_price' => 2500, 'status' => 'published']);
    }

    public function test_a_review_shows_only_after_approval_and_hides_again_when_rejected(): void
    {
        $this->postJson(self::PUBLIC_URL, [
            'name' => 'Anne-Marie',
            'email' => 'anne@example.com',
            'rating' => 4,
            'comment' => 'Soft fabric and quick delivery.',
            'breakdown' => ['quality' => 5, 'delivery' => 4],
        ])->assertCreated()->assertJsonPath('data.status', 'pending');

        $review = Review::query()->sole();
        $this->getJson(self::PUBLIC_URL)->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('summary.count', 0);

        $this->actingAs($this->superAdmin());

        $this->getJson('/api/v1/test/reviews')
            ->assertOk()
            ->assertJsonPath('data.items.0.subject.title', 'Linen Throw Blanket')
            ->assertJsonPath('data.items.0.subject.url', '/products/linen-throw-blanket');

        $this->patchJson("/api/v1/test/reviews/{$review->id}/status", ['status' => 'approved'])->assertOk();
        $this->putJson("/api/v1/test/reviews/{$review->id}/reply", ['reply' => 'Thank you, Anne-Marie!'])->assertOk();

        $this->getJson(self::PUBLIC_URL)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.reply', 'Thank you, Anne-Marie!')
            ->assertJsonPath('summary.count', 1)
            ->assertJsonPath('summary.average', 4);

        $this->patchJson("/api/v1/test/reviews/{$review->id}/status", ['status' => 'rejected'])->assertOk();
        $this->getJson(self::PUBLIC_URL)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_reviews_reject_markup_and_repeat_reviews(): void
    {
        $this->postJson(self::PUBLIC_URL, [
            'name' => '<b>Bot</b>',
            'email' => 'bot@example.com',
            'rating' => 5,
            'comment' => 'Nice <script>alert(1)</script>',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name', 'comment']);

        $review = ['name' => 'Rafiq Ahmed', 'email' => 'rafiq@example.com', 'rating' => 5, 'comment' => 'Wonderful product!'];
        $this->postJson(self::PUBLIC_URL, $review)->assertCreated();
        $this->postJson(self::PUBLIC_URL, $review)->assertUnprocessable()->assertJsonValidationErrors(['email']);
    }

    private function superAdmin(): User
    {
        $role = Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $user = User::factory()->create(['user_type' => 'admin']);
        $user->roles()->attach($role);

        return $user;
    }
}
