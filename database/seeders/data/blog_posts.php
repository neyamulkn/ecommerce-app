<?php

/*
| Shopping and store articles for the demo blog, added after BlogSeeder's first posts. `image` is an optional demo
| photo path under public/; leave it null when no suitable image exists.
*/

$post = fn (string $title, string $slug, ?string $image, string $category, array $tags, string $excerpt, string $content, string $seoDescription, string $keyword, bool $featured = false): array => [
    'title' => $title,
    'slug' => $slug,
    'image' => $image,
    'excerpt' => $excerpt,
    'content' => $content,
    'status' => 'published',
    'is_featured' => $featured,
    'allow_comments' => true,
    'seo_title' => $title,
    'seo_description' => $seoDescription,
    'canonical_url' => null,
    'focus_keyword' => $keyword,
    'category' => $category,
    'tags' => $tags,
    'comments' => [],
];

return [
    $post(
        'Caring for Cotton and Linen So They Last Longer',
        'caring-for-cotton-and-linen',
        null,
        'product-care',
        ['care-tips', 'fashion', 'home-living'],
        'Simple washing, drying, and storage habits that keep cotton clothing and bedsheets looking new.',
        <<<'HTML'
<p>Cotton and linen are comfortable in a warm climate, but they need a little care to keep their colour and shape.</p>
<h2>Washing</h2>
<p>Read the care label first. Wash dark and light colours separately, use a mild detergent, and turn printed garments inside out. Cold or lukewarm water reduces shrinking and fading.</p>
<h2>Drying</h2>
<p>Dry in shade rather than strong direct sun, which fades colours quickly. Shake items out before hanging so they dry with fewer creases.</p>
<h2>Storage</h2>
<ul><li>Store only fully dry items to prevent mildew.</li><li>Fold heavy items instead of hanging them.</li><li>Use breathable cotton bags rather than plastic for long storage.</li></ul>
<p>With these habits, a good bedsheet set or kurta can stay in regular use for years.</p>
HTML,
        'Keep cotton and linen clothing and bedsheets looking new with simple washing, drying, and storage tips.',
        'cotton care tips',
    ),
    $post(
        'Eid Gift Ideas for Every Budget',
        'eid-gift-ideas-for-every-budget',
        null,
        'gift-ideas',
        ['gifts', 'budget', 'online-shopping'],
        'Thoughtful gift ideas for family, friends, and colleagues, from small treats to special surprises.',
        <<<'HTML'
<p>A good gift shows that you thought about the person, not how much you spent. Here are ideas across a few price ranges.</p>
<h2>Under BDT 1,000</h2>
<p>Scented candles, quality notebooks, attar sets, or a box of premium dates make simple and welcome gifts.</p>
<h2>BDT 1,000 to 5,000</h2>
<p>Consider a cotton panjabi or salwar set, a leather wallet, a wireless earbud pair, or a decorative home item.</p>
<h2>Special gifts</h2>
<p>For close family, a smartwatch, a kitchen appliance, or a jewellery piece can be memorable. Order early, because delivery times are longer in the days before Eid.</p>
<h2>Make it personal</h2>
<p>Add a handwritten note or choose gift wrapping at checkout. If you are not sure about sizes, choose items with an easy exchange policy.</p>
HTML,
        'Find Eid gift ideas for every budget, with tips on ordering early, gift wrapping, and easy exchanges.',
        'Eid gift ideas',
        true,
    ),
    $post(
        'Shopping Safely Online: How to Spot Genuine Deals',
        'shopping-safely-online-genuine-deals',
        null,
        'payments-security',
        ['safety', 'payments', 'online-shopping'],
        'Learn how to recognise genuine discounts, protect your account, and avoid common online shopping scams.',
        <<<'HTML'
<p>Big discounts are exciting, but a deal is only good if the product is genuine and the seller is trustworthy.</p>
<h2>Check the seller and product</h2>
<p>Read recent reviews with photos, compare the product description with the manufacturer's specifications, and check whether the warranty is official.</p>
<h2>Watch for warning signs</h2>
<ul><li>Prices far below every other seller.</li><li>Requests to pay outside the website checkout.</li><li>Messages asking for your OTP, PIN, or password.</li><li>Pressure to decide within minutes.</li></ul>
<h2>Protect your account</h2>
<p>Use a strong password, keep your phone number up to date, and log out on shared devices. We will never ask for your one-time password by phone or message.</p>
HTML,
        'Recognise genuine online deals, protect your account, and avoid common shopping scams with these tips.',
        'safe online shopping',
    ),
    $post(
        'Buying in Bulk: A Guide to Wholesale Orders for Small Shops',
        'wholesale-orders-for-small-shops',
        null,
        'wholesale-business',
        ['wholesale', 'buying-guide', 'bangladesh'],
        'How resellers and small shops can plan wholesale orders, compare tier pricing, and manage stock.',
        <<<'HTML'
<p>Wholesale buying lowers the unit price, but only when the stock actually sells. A little planning protects your cash flow.</p>
<h2>Start with your best sellers</h2>
<p>Review your sales for the last few months and order more of the items that move quickly. Test new products in smaller quantities first.</p>
<h2>Compare tier pricing</h2>
<p>Many products offer lower prices at higher quantities. Calculate the total cost including delivery, and check whether mixing sizes or colours still qualifies for the tier.</p>
<h2>Plan storage and delivery</h2>
<ul><li>Confirm you have dry, secure space for the stock.</li><li>Ask for split deliveries if space is limited.</li><li>Check each carton on arrival and report damage within the stated time.</li></ul>
<p>Contact our sales team for a custom quotation on large or recurring orders.</p>
HTML,
        'Plan wholesale orders for a small shop by comparing tier pricing, total delivery cost, and storage needs.',
        'wholesale orders',
    ),
];
