<?php

namespace Database\Seeders;

use App\Models\BlogCategory;
use App\Models\BlogComment;
use App\Models\BlogPost;
use App\Models\BlogTag;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BlogSeeder extends Seeder
{
    // A post's own wide photo, when one exists, lives at this folder as <slug>.jpg.
    private const PHOTO_FOLDER = '/assets/images/demo/blog/';

    public function run(): void
    {
        $author = User::query()
            ->where('status', 'active')
            ->where('user_type', 'admin')
            ->oldest('id')
            ->first() ?? User::query()->where('status', 'active')->oldest('id')->first();

        if (! $author) {
            $this->command?->warn('BlogSeeder skipped because no active user is available as an author.');

            return;
        }

        DB::transaction(function () use ($author): void {
            $categories = $this->seedCategories();
            $tags = $this->seedTags();

            foreach ($this->posts() as $index => $data) {
                $categorySlug = $data['category'];
                $tagSlugs = $data['tags'];
                $comments = $data['comments'];
                $image = $this->postPhoto($data['slug']) ?? $data['image'] ?? null;
                unset($data['category'], $data['tags'], $data['comments'], $data['image']);

                $post = BlogPost::withTrashed()->firstOrNew(['slug' => $data['slug']]);
                if ($post->trashed()) {
                    $post->restore();
                }

                // A long-form article may live in data/blog_content/<slug>.html; the text here is the fallback.
                $data['content'] = $this->articleContent($data['slug']) ?? $data['content'];

                $post->fill([
                    ...$data,
                    'author_id' => $author->id,
                    'category_id' => $categories[$categorySlug]->id,
                    'featured_image' => $image,
                    'featured_image_alt' => $data['title'],
                    'published_at' => now()->subDays(($index + 1) * 3),
                    'reading_time' => max(1, (int) ceil(str_word_count(strip_tags($data['content'])) / 220)),
                ])->save();

                $post->tags()->sync(collect($tagSlugs)->map(fn (string $slug): int => $tags[$slug]->id)->all());
                $this->seedComments($post, $comments, $author);
            }
        });

        $this->command?->info('Store blog categories, posts, tags, and comments seeded successfully.');
    }

    /** @return array<string, BlogCategory> */
    private function seedCategories(): array
    {
        $items = [
            ['name' => 'Buying Guides', 'slug' => 'buying-guides', 'description' => 'Practical advice for choosing the right product at the right price.'],
            ['name' => 'Product Care', 'slug' => 'product-care', 'description' => 'Care, cleaning, and maintenance tips that help products last longer.'],
            ['name' => 'Delivery & Returns', 'slug' => 'delivery-returns', 'description' => 'How orders are shipped, tracked, returned, and exchanged.'],
            ['name' => 'Gift Ideas', 'slug' => 'gift-ideas', 'description' => 'Gift suggestions for festivals, birthdays, and special occasions.'],
            ['name' => 'Payments & Security', 'slug' => 'payments-security', 'description' => 'Safe payment methods and tips for secure online shopping.'],
            ['name' => 'Wholesale & Business', 'slug' => 'wholesale-business', 'description' => 'Bulk ordering and sourcing advice for resellers and small shops.'],
        ];

        return collect($items)->mapWithKeys(function (array $data): array {
            $category = BlogCategory::withTrashed()->firstOrNew(['slug' => $data['slug']]);
            if ($category->trashed()) {
                $category->restore();
            }
            $category->fill([...$data, 'parent_id' => null, 'is_active' => true])->save();

            return [$category->slug => $category];
        })->all();
    }

    /** @return array<string, BlogTag> */
    private function seedTags(): array
    {
        $names = ['Buying Guide', 'Online Shopping', 'Bangladesh', 'Electronics', 'Fashion', 'Home & Living', 'Delivery', 'Returns', 'Payments', 'Safety', 'Gifts', 'Care Tips', 'Wholesale', 'Budget'];

        return collect($names)->mapWithKeys(function (string $name): array {
            $slug = Str::slug($name);
            $tag = BlogTag::withTrashed()->firstOrNew(['slug' => $slug]);
            if ($tag->trashed()) {
                $tag->restore();
            }
            $tag->fill(['name' => $name, 'is_active' => true])->save();

            return [$slug => $tag];
        })->all();
    }

    /** The post's own photo, or null when it has none. */
    private function postPhoto(string $slug): ?string
    {
        $photo = self::PHOTO_FOLDER.$slug.'.jpg';

        return is_file(public_path($photo)) ? $photo : null;
    }

    /** The long-form article for a post, from data/blog_content/<slug>.html, or null when there is none. */
    private function articleContent(string $slug): ?string
    {
        $path = __DIR__.'/data/blog_content/'.$slug.'.html';

        return is_file($path) ? trim((string) file_get_contents($path)) : null;
    }

    private function seedComments(BlogPost $post, array $comments, User $moderator): void
    {
        $firstComment = null;

        foreach ($comments as $index => $data) {
            $comment = BlogComment::withTrashed()->firstOrNew([
                'blog_post_id' => $post->id,
                'email' => $data['email'],
                'content' => $data['content'],
            ]);
            if ($comment->trashed()) {
                $comment->restore();
            }

            $status = $data['status'] ?? 'approved';
            $comment->fill([
                'parent_id' => null,
                'user_id' => null,
                'name' => $data['name'],
                'status' => $status,
                'approved_at' => $status === 'approved' ? now()->subDays(2) : null,
                'moderated_by' => $status === 'approved' ? $moderator->id : null,
                'ip_hash' => hash('sha256', "blog-seeder-{$post->id}-{$index}"),
                'user_agent' => 'Demo Blog Seeder',
                'created_at' => now()->subDays(2)->addHours($index),
            ])->save();

            $firstComment ??= $comment;
        }

        if ($firstComment && $firstComment->status === 'approved') {
            $replyContent = 'Thank you for reading. We are glad the guide was helpful, and we will keep the information updated.';
            $reply = BlogComment::withTrashed()->firstOrNew([
                'blog_post_id' => $post->id,
                'email' => $moderator->email,
                'content' => $replyContent,
            ]);
            if ($reply->trashed()) {
                $reply->restore();
            }
            $reply->fill([
                'parent_id' => $firstComment->id,
                'user_id' => $moderator->id,
                'name' => $moderator->name,
                'status' => 'approved',
                'approved_at' => now()->subDay(),
                'moderated_by' => $moderator->id,
                'ip_hash' => hash('sha256', "blog-seeder-reply-{$post->id}"),
                'user_agent' => 'Demo Blog Seeder',
                'created_at' => now()->subDay(),
            ])->save();
        }
    }

    private function posts(): array
    {
        return [...$this->firstPosts(), ...require __DIR__.'/data/blog_posts.php'];
    }

    private function firstPosts(): array
    {
        return [
            [
                'title' => 'How to Choose the Right Smartphone for Your Budget',
                'slug' => 'choose-right-smartphone-for-your-budget',
                'excerpt' => 'Focus on the features you actually use, compare the full price, and check warranty terms before you buy a new phone.',
                'content' => <<<'HTML'
<p>A higher price does not always mean a better phone for you. Start with how you use your current phone every day, then match the specifications to those habits.</p>
<h2>Decide what matters most</h2>
<p>If you mostly message, browse, and watch videos, battery life and screen quality matter more than raw processing power. If you take a lot of photos, compare sample pictures in low light rather than the megapixel number.</p>
<h2>Check storage and memory</h2>
<p>Apps, photos, and updates fill storage faster than expected. Choose at least enough internal storage for two years of use, and check whether the phone supports a memory card.</p>
<h2>Compare the complete price</h2>
<ul><li>Is a charger included in the box?</li><li>Is the warranty official or seller-provided?</li><li>Are delivery and installment charges included?</li><li>Is there a return window if the device is faulty?</li></ul>
<p>Read recent customer reviews for the exact model and variant, and keep your invoice safe for warranty claims.</p>
HTML,
                'status' => 'published', 'is_featured' => true, 'allow_comments' => true,
                'seo_title' => 'How to Choose the Right Smartphone for Your Budget',
                'seo_description' => 'Compare battery, camera, storage, warranty, and total price to choose a smartphone that fits your budget and daily use.',
                'canonical_url' => null, 'focus_keyword' => 'smartphone buying guide',
                'category' => 'buying-guides', 'tags' => ['buying-guide', 'electronics', 'online-shopping'],
                'comments' => [
                    ['name' => 'Nusrat Jahan', 'email' => 'nusrat.reader@example.com', 'content' => 'The point about checking whether the warranty is official saved me from a bad deal last month.'],
                    ['name' => 'Mahmud Hasan', 'email' => 'mahmud.reader@example.com', 'content' => 'Please write a similar guide for laptops for students.'],
                ],
            ],
            [
                'title' => 'Cash on Delivery, bKash or Card: Choosing a Payment Method',
                'slug' => 'cash-on-delivery-bkash-or-card',
                'excerpt' => 'Each payment option has its own strengths. Here is how to pick the one that suits your order.',
                'content' => <<<'HTML'
<p>Our checkout supports several payment methods. The best choice depends on the order value, how quickly you want it confirmed, and how you prefer to keep records.</p>
<h2>Cash on delivery</h2>
<p>Pay the delivery person when your parcel arrives. Keep the exact amount ready and check the parcel seal before paying. Some high-value items may require a partial advance.</p>
<h2>Mobile wallets</h2>
<p>Paying with a mobile wallet confirms the order immediately. Always pay through the checkout page, and keep the transaction ID until the order is marked as paid.</p>
<h2>Cards</h2>
<p>Card payments are processed by a secure payment gateway. We never ask for your card PIN or one-time password by phone or message.</p>
<p>Whatever you choose, your order number and invoice are available from your account page.</p>
HTML,
                'status' => 'published', 'is_featured' => false, 'allow_comments' => true,
                'seo_title' => 'Cash on Delivery, Mobile Wallet or Card: Which to Choose',
                'seo_description' => 'Understand cash on delivery, mobile wallet, and card payments so you can choose the right method for each order.',
                'canonical_url' => null, 'focus_keyword' => 'online payment methods',
                'category' => 'payments-security', 'tags' => ['payments', 'online-shopping', 'bangladesh'],
                'comments' => [
                    ['name' => 'Karim Hossain', 'email' => 'karim.reader@example.com', 'content' => 'Good reminder to keep the transaction ID. It made confirming my order much faster.'],
                    ['name' => 'Sadia Islam', 'email' => 'sadia.reader@example.com', 'content' => 'Is partial advance required for furniture orders as well?', 'status' => 'pending'],
                ],
            ],
            [
                'title' => 'How Delivery Works: From Order Confirmation to Your Doorstep',
                'slug' => 'how-delivery-works',
                'excerpt' => 'What happens after you place an order, how long delivery usually takes, and how to track your parcel.',
                'content' => <<<'HTML'
<p>Once you place an order, it moves through a few simple stages. Knowing them helps you plan when to expect your parcel.</p>
<h2>1. Order confirmation</h2>
<p>You receive an order number such as ORD-10482 by email or SMS. Our team may call to confirm the address for cash-on-delivery orders.</p>
<h2>2. Packing and dispatch</h2>
<p>Items are picked, quality-checked, and packed at the warehouse. When the parcel is handed to the courier, the order status changes to shipped and a tracking number is added.</p>
<h2>3. Delivery</h2>
<p>Inside Dhaka, most orders arrive within one to three working days. Outside Dhaka, allow three to five working days. Public holidays and bad weather can add delays.</p>
<h2>Tracking your order</h2>
<p>Use the order tracking page with your order number and phone number, or open the order from your account. Contact support if the status has not changed for more than two working days.</p>
HTML,
                'status' => 'published', 'is_featured' => true, 'allow_comments' => true,
                'seo_title' => 'How Online Order Delivery Works',
                'seo_description' => 'Learn how orders are confirmed, packed, shipped, and delivered, and how to track your parcel.',
                'canonical_url' => null, 'focus_keyword' => 'order delivery time',
                'category' => 'delivery-returns', 'tags' => ['delivery', 'online-shopping', 'bangladesh'],
                'comments' => [
                    ['name' => 'Tanvir Rahman', 'email' => 'tanvir.reader@example.com', 'content' => 'My order outside Dhaka arrived in four days, exactly as described here.'],
                ],
            ],
            [
                'title' => 'Returns and Exchanges Made Simple',
                'slug' => 'returns-and-exchanges-made-simple',
                'excerpt' => 'Wrong size or a damaged item? Here is how to request a return or exchange quickly.',
                'content' => <<<'HTML'
<p>We want every order to arrive right, but when it does not, returning or exchanging an item should be easy.</p>
<h2>Check the item on arrival</h2>
<p>Open the parcel soon after delivery. If the item is damaged, incorrect, or missing parts, take clear photos of the product and packaging.</p>
<h2>Request a return</h2>
<p>Open the order from your account and choose the item you want to return, or contact support with your order number. Most items can be returned within seven days of delivery if they are unused and in original packaging.</p>
<h2>Refunds and exchanges</h2>
<ul><li>Exchanges are shipped once the returned item passes inspection.</li><li>Refunds go back to the original payment method or as store credit.</li><li>Hygiene items and custom orders may not be returnable.</li></ul>
<p>Always check the return policy shown on the product page before ordering.</p>
HTML,
                'status' => 'published', 'is_featured' => false, 'allow_comments' => true,
                'seo_title' => 'How to Return or Exchange an Online Order',
                'seo_description' => 'Follow these simple steps to request a return, exchange, or refund for an online order.',
                'canonical_url' => null, 'focus_keyword' => 'return and exchange policy',
                'category' => 'delivery-returns', 'tags' => ['returns', 'delivery', 'online-shopping'],
                'comments' => [
                    ['name' => 'Ayesha Noor', 'email' => 'ayesha.noor@example.com', 'content' => 'The tip about photographing the packaging is very helpful.'],
                ],
            ],
        ];
    }
}
