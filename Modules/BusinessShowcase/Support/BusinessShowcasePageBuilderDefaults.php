<?php

namespace Modules\BusinessShowcase\Support;

final class BusinessShowcasePageBuilderDefaults
{
    public const HOME_VERSION = 30;

    public const PAGE_VERSION = 7;

    private const ASSET_BASE = '/storage/business-showcase/trustcool';

    private const NAVY = '#2D4477';

    private const BLUE = '#1686C4';

    private const CYAN = '#10B6C7';

    private const INK = '#21365F';

    private const MUTED = '#66758F';

    private const PALE = '#F1F8FA';

    private static string $page = 'business-showcase';

    private static int $columnSequence = 0;

    private static int $widgetSequence = 0;

    /** @return array<int, array<string, mixed>> */
    public static function homeSections(): array
    {
        self::reset('business-showcase-home');

        return [
            self::homeHero(),
            self::categorySection(),
            self::moduleCollection('featured-products', 'BusinessShowcaseProducts', [
                'eyebrow' => 'Commercial equipment',
                'title' => 'Best Selling Products',
                'subtitle' => 'Explore dependable refrigeration, ice-making and cold-chain equipment for demanding operations.',
                'featuredOnly' => true,
                'limit' => 6,
                'buttonText' => 'View All Products',
                'buttonLink' => '/products',
            ], 4, [
                'showPrice' => false,
                'showDetails' => false,
                'sectionPaddingByDevice' => self::responsive(
                    ['top' => 40, 'bottom' => 72],
                    ['top' => 36, 'bottom' => 60],
                    ['top' => 30, 'bottom' => 52],
                ),
            ]),
            self::facilityVideo(),
            self::industrySolutionsSection(),
            self::projectJourneySection(),
            self::moduleCollection('projects', 'BusinessShowcaseProjects', [
                'eyebrow' => 'Selected work',
                'title' => 'See how solutions come together',
                'subtitle' => 'Explore selected cold rooms, commercial kitchens and refrigeration installations.',
                'featuredOnly' => false,
                'limit' => 3,
                'buttonText' => 'View All Projects',
                'buttonLink' => '/projects',
            ], 3, [
                'sectionPaddingByDevice' => self::responsive(
                    ['top' => 64, 'bottom' => 64],
                    ['top' => 54, 'bottom' => 54],
                    ['top' => 46, 'bottom' => 46],
                ),
            ]),
            self::moduleCollection('clients', 'BusinessShowcaseClients', [
                'eyebrow' => 'Business relationships',
                'title' => 'Clients & partners',
                'subtitle' => 'Organizations connected through products, projects and technical support.',
                'relationship' => 'all',
                'featuredOnly' => false,
                'limit' => 10,
                'buttonText' => 'View All Clients',
                'buttonLink' => '/clients',
            ], 6, [
                'displayStyle' => 'logo-wall',
                'showName' => true,
                'showDescription' => false,
                'logoSize' => 'medium',
                'columnsByDevice' => self::responsive(6, 3, 2),
                'sectionPaddingByDevice' => self::responsive(
                    ['top' => 56, 'bottom' => 56],
                    ['top' => 48, 'bottom' => 48],
                    ['top' => 40, 'bottom' => 40],
                ),
            ]),
            self::testimonialSection(),
            self::blogSection(),
            self::contactSection('home-contact'),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public static function definitions(): array
    {
        return [
            self::definition(
                'About Us',
                'about-us',
                'about',
                'About Our Commercial Refrigeration Company',
                'Learn about our commercial refrigeration experience, quality standards and customer support.',
                fn (): array => self::aboutPage(),
            ),
            self::definition(
                'Solutions',
                'solutions',
                'custom',
                'Commercial Refrigeration and Cold-Chain Solutions',
                'Explore practical refrigeration, cold-room and food-service solutions for modern businesses.',
                fn (): array => self::solutionsPage(),
            ),
            self::definition(
                'Blog',
                'blog',
                'blog',
                'Commercial Refrigeration Insights and Guides',
                'Read practical guides about refrigeration equipment, cold-chain planning, maintenance and efficient operation.',
                fn (): array => self::blogPage(),
            ),
            self::definition(
                'Contact',
                'contact',
                'contact',
                'Contact Our Commercial Refrigeration Team',
                'Contact our team for product selection, project consultation, installation and service support.',
                fn (): array => self::contactPage(),
            ),
            self::definition(
                'Privacy Policy',
                'privacy-policy',
                'legal',
                'Privacy Policy | TrustCool Cold Chain Solution Ltd',
                'Learn how TrustCool collects, uses and protects information submitted through this website.',
                fn (): array => self::privacyPolicyPage(),
            ),
            self::definition(
                'Terms & Conditions',
                'terms-conditions',
                'legal',
                'Terms & Conditions | TrustCool Cold Chain Solution Ltd',
                'Read the terms that apply when using the TrustCool product catalogue and business website.',
                fn (): array => self::termsPage(),
            ),
        ];
    }

    /** @return array<string, mixed> */
    private static function definition(
        string $name,
        string $slug,
        string $type,
        string $metaTitle,
        string $metaDescription,
        callable $sections,
    ): array {
        self::reset($slug);

        return [
            'name' => $name,
            'slug' => $slug,
            'type' => $type,
            'meta_title' => $metaTitle,
            'meta_description' => $metaDescription,
            'sections' => $sections(),
        ];
    }

    private static function reset(string $page): void
    {
        self::$page = $page;
        self::$columnSequence = 0;
        self::$widgetSequence = 0;
    }

    private static function homeHero(): array
    {
        return self::section('hero', [
            self::column('hero-slider', '100%', [
                self::widget('hero-slider', 'Slider', [
                    'ariaLabel' => 'TrustCool cold-chain solutions',
                    'headingTag' => 'h1',
                    'slides' => [
                        [
                            'title' => 'Reliable cold-chain solutions for modern business',
                            'description' => 'Plan dependable refrigeration for supermarkets, retail stores and food businesses with equipment selected around your daily operation.',
                            'imageSource' => 'url',
                            'image' => self::asset('hero-supermarket-refrigeration.jpeg'),
                            'buttonText' => 'Explore Products',
                            'buttonLink' => '/products',
                            'openInNewTab' => false,
                        ],
                        [
                            'title' => 'Commercial refrigeration built for busy kitchens',
                            'description' => 'Keep ingredients organized, accessible and consistently chilled with practical solutions for restaurants, cafés and professional kitchens.',
                            'imageSource' => 'url',
                            'image' => self::asset('hero-commercial-kitchen.jpeg'),
                            'buttonText' => 'Explore Kitchen Solutions',
                            'buttonLink' => '/products',
                            'openInNewTab' => false,
                        ],
                        [
                            'title' => 'The right equipment for every operation',
                            'description' => 'Compare commercial refrigerators, display chillers, freezers and specialist cold-chain equipment backed by local consultation and support.',
                            'imageSource' => 'url',
                            'image' => self::asset('commercial-refrigeration-range.jpeg'),
                            'buttonText' => 'Browse All Equipment',
                            'buttonLink' => '/products',
                            'openInNewTab' => false,
                        ],
                    ],
                ], [
                    'autoplay' => true,
                    'interval' => 7000,
                    'transitionDuration' => 900,
                    'contentAnimation' => 'character-reveal',
                    'contentAnimationDuration' => 680,
                    'contentAnimationDelay' => 160,
                    'contentAnimationAccent' => self::CYAN,
                    'characterDelay' => 24,
                    'imageAnimation' => 'gentle-zoom',
                    'loop' => true,
                    'pauseOnHover' => true,
                    'alignment' => self::responsive('left'),
                    'sliderWidth' => '100%',
                    'heightByDevice' => self::responsive(640, 560, 520),
                    'sliderHeight' => '640px',
                    'objectFit' => 'cover',
                    'imageBackgroundColor' => self::NAVY,
                    'radius' => 0,
                    'flush' => true,
                    'showShadow' => false,
                    'titleSizeByDevice' => self::responsive(64, 52, 38),
                    'descriptionSizeByDevice' => self::responsive(20, 18, 16),
                    'contentMaxWidthByDevice' => self::responsive(700, 600, 340),
                    'contentPaddingByDevice' => self::responsive(84, 48, 24),
                    'overlayOpacity' => 48,
                    'overlayTextColor' => '#FFFFFF',
                    'showArrows' => true,
                    'showDots' => true,
                    'buttonColor' => self::CYAN,
                    'buttonTextColor' => '#FFFFFF',
                ]),
            ], ['verticalAlign' => self::responsive('stretch')]),
        ], self::NAVY, [0, 0, 0, 0], ['gap' => 0, 'contentWidthPreset' => 'full'], true);
    }

    private static function categorySection(): array
    {
        return self::section('categories', [
            self::column('categories', '100%', [
                self::widget('categories', 'BusinessShowcaseCategories', [
                    'eyebrow' => 'Product by category',
                    'title' => 'Find the right equipment faster',
                    'subtitle' => 'Browse the main commercial cooling categories, then compare product details and specifications.',
                    'sourceMode' => 'dynamic',
                    'selectedCategories' => [],
                    'orderBy' => 'admin_order',
                    'limit' => 6,
                    'buttonText' => 'View All Products',
                    'buttonLink' => '/products',
                ], [
                    'columnsByDevice' => self::responsive(3, 2, 1),
                    'headingAlignment' => 'center',
                    'showDescription' => true,
                    'showProductCount' => false,
                    'sectionPaddingByDevice' => self::responsive(
                        ['top' => 72, 'bottom' => 32],
                        ['top' => 60, 'bottom' => 28],
                        ['top' => 50, 'bottom' => 24],
                    ),
                    'background' => ['type' => 'color', 'color' => 'transparent'],
                ], 'module', 'business-showcase'),
            ]),
        ], self::PALE, [0, 24, 0, 24]);
    }

    private static function industrySolutionsSection(): array
    {
        $items = [
            [
                'imageSource' => 'url',
                'image' => self::asset('hero-commercial-kitchen.jpeg'),
                'title' => 'Restaurants & cafés',
                'description' => 'Preparation, storage, beverage and ice solutions planned around a busy service workflow.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
            [
                'imageSource' => 'url',
                'image' => self::asset('commercial-refrigeration-range.jpeg'),
                'title' => 'Hotels & hospitality',
                'description' => 'Dependable equipment for kitchens, banquets, bars, guestrooms and back-of-house operations.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
            [
                'imageSource' => 'url',
                'image' => self::asset('hero-supermarket-refrigeration.jpeg'),
                'title' => 'Supermarkets & retail',
                'description' => 'Display refrigeration and frozen storage that support visibility, access and temperature control.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
            [
                'imageSource' => 'url',
                'image' => self::asset('cake-display-chiller.jpeg'),
                'title' => 'Bakeries & dessert shops',
                'description' => 'Attractive chilled display and production equipment for cakes, gelato and prepared desserts.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
            [
                'imageSource' => 'url',
                'image' => self::asset('cold-chain-solutions-banner.jpeg'),
                'title' => 'Cold storage & logistics',
                'description' => 'Cold rooms and temperature-controlled storage planned around capacity and product movement.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
            [
                'imageSource' => 'url',
                'image' => self::asset('roll-in-blast-chiller-double.jpeg'),
                'title' => 'Food production',
                'description' => 'Rapid chilling, process support and dependable storage for controlled production workflows.',
                'buttonText' => 'Explore solutions',
                'buttonLink' => '/solutions',
            ],
        ];

        return self::cardsSection(
            'industries',
            'Solutions by industry',
            'Start with the way your business operates',
            'Choose an industry to understand the products and project support that fit your environment.',
            $items,
            3,
            '#FFFFFF',
            [
                'cardLinkMode' => 'whole-card',
                'cardPadding' => 18,
                'cardRadius' => 20,
                'itemGap' => 22,
                'mediaPlacementByDevice' => self::responsive('top'),
                'mediaAlignmentByDevice' => self::responsive('center'),
                'imageWidthByDevice' => self::responsive(100),
                'imageHeightByDevice' => self::responsive(190, 180, 170),
                'imageHeightMode' => 'fixed',
                'imageObjectFit' => 'cover',
                'mediaPadding' => 0,
                'mediaRadius' => 15,
                'headingAlign' => 'left',
                'cardAlign' => 'left',
                'buttonBgColor' => 'transparent',
                'buttonTextColor' => self::BLUE,
                'motionEnabled' => true,
                'hoverEffect' => 'lift',
            ],
            [72, 24, 72, 24],
        );
    }

    private static function customerJourneySection(): array
    {
        return self::cardsSection(
            'customer-journey',
            'A clear project journey',
            'Know what happens from first enquiry to after-sales support',
            'A simple, coordinated process helps customers make informed decisions without unnecessary complexity.',
            [
                self::iconCard('MessageSquareText', '01 · Share your requirement', 'Tell us the product, capacity, temperature, space and daily operating need.'),
                self::iconCard('ScanSearch', '02 · Review & recommendation', 'The team reviews the requirement and explains suitable products or project options.'),
                self::iconCard('PackageCheck', '03 · Supply & installation', 'Delivery, placement and installation are coordinated according to the agreed scope.'),
                self::iconCard('Headset', '04 · Handover & support', 'Operation is checked, practical guidance is shared and support remains available.'),
            ],
            4,
            self::NAVY,
            [
                'cardBgColor' => '#364F7E',
                'cardBorderColor' => '#526A95',
                'cardShadow' => 'none',
                'titleColor' => '#FFFFFF',
                'subtitleColor' => '#C7D6EE',
                'eyebrowColor' => '#7DE7F2',
                'itemTitleColor' => '#FFFFFF',
                'itemTextColor' => '#D3E2EC',
                'iconColor' => '#FFFFFF',
                'mediaBgColor' => self::BLUE,
                'imageWidthByDevice' => self::responsive(56),
                'imageHeightByDevice' => self::responsive(56),
                'mediaRadius' => 16,
                'cardPadding' => 24,
                'motionEnabled' => true,
                'hoverEffect' => 'lift',
            ],
            [72, 24, 72, 24],
        );
    }

    private static function testimonialSection(): array
    {
        return self::section('testimonials', [
            self::column('testimonials', '100%', [
                self::widget('testimonials', 'Testimonial', [
                    'sourceMode' => 'manual',
                    'eyebrow' => 'Customer feedback',
                    'title' => 'What customers value in the experience',
                    'subtitle' => 'Feedback focused on communication, practical recommendations and support throughout the work.',
                    'rating' => '',
                    'reviewText' => '',
                    'reviewLink' => '',
                    'testimonials' => [
                        [
                            'quote' => 'The team explained the available options clearly and helped us select equipment that matched our kitchen workflow.',
                            'name' => 'Restaurant customer',
                            'role' => 'Commercial kitchen equipment',
                            'avatarSource' => 'none',
                            'avatar' => '',
                            'rating' => 5,
                        ],
                        [
                            'quote' => 'Communication stayed straightforward from the initial requirement through delivery and installation coordination.',
                            'name' => 'Retail operations customer',
                            'role' => 'Display refrigeration project',
                            'avatarSource' => 'none',
                            'avatar' => '',
                            'rating' => 5,
                        ],
                        [
                            'quote' => 'We appreciated the practical guidance during handover and the ability to contact the team when support was needed.',
                            'name' => 'Food production customer',
                            'role' => 'Cold-chain equipment support',
                            'avatarSource' => 'none',
                            'avatar' => '',
                            'rating' => 5,
                        ],
                    ],
                ], [
                    'columnsByDevice' => self::responsive(3, 2, 1),
                    'showAvatar' => false,
                    'showRole' => true,
                    'showRating' => true,
                    'showQuoteIcon' => true,
                    'displayMode' => 'grid',
                    'headingAlign' => 'left',
                    'cardAlign' => 'left',
                    'contentWidth' => 1180,
                    'cardGap' => 20,
                    'cardRadius' => 20,
                    'cardPadding' => 26,
                    'cardBorderWidth' => 1,
                    'cardShadow' => 'soft',
                    'cardBackground' => '#FFFFFF',
                    'cardBorderColor' => '#D7E4EC',
                    'headingSize' => 42,
                    'eyebrowColor' => self::CYAN,
                    'headingColor' => self::INK,
                    'descriptionColor' => self::MUTED,
                    'quoteColor' => '#43546D',
                    'nameColor' => self::INK,
                    'roleColor' => self::MUTED,
                    'ratingColor' => '#F5A800',
                    'accentColor' => self::CYAN,
                ]),
            ]),
        ], self::PALE, [72, 24, 72, 24]);
    }

    private static function aboutSection(): array
    {
        return self::section('company-profile', [
            self::column('company-profile', '100%', [
                self::widget('company-profile', 'ContentMedia', [
                    'eyebrow' => 'Company profile',
                    'headingTag' => 'h2',
                    'title' => 'Practical cold-chain solutions for businesses across Bangladesh',
                    'description' => 'TrustCool Cold Chain Solution Ltd supports restaurants, hotels, supermarkets, food processors and storage operations with commercial refrigeration equipment, cold rooms and project assistance. We focus on understanding the required capacity, temperature, workflow and site conditions before recommending a solution, then coordinate supply, installation, testing and after-sales support.',
                    'collapsibleDescription' => true,
                    'descriptionLines' => 3,
                    'buttonText' => 'Explore Our Solutions',
                    'buttonLink' => '/solutions',
                    'buttonNewTab' => false,
                    'mediaSource' => 'image',
                    'image' => self::asset('customer-service-support.jpeg'),
                    'galleryImages' => [
                        ['imageSource' => 'url', 'image' => self::asset('commercial-refrigeration-range.jpeg')],
                        ['imageSource' => 'url', 'image' => self::asset('hero-commercial-kitchen.jpeg')],
                    ],
                    'mediaPosition' => 'left',
                    'imageObjectFit' => 'cover',
                    'imageHeight' => 260,
                    'imageRadius' => 24,
                ], [
                    'background' => ['type' => 'color', 'color' => self::PALE],
                    'contentMedia' => [
                        'contentAlign' => 'left',
                        'maxWidth' => 1240,
                        'contentWidth' => 820,
                        'gap' => 58,
                        'verticalPadding' => 78,
                        'titleSize' => 44,
                        'descriptionSize' => 17,
                        'eyebrowColor' => self::CYAN,
                        'titleColor' => self::INK,
                        'descriptionColor' => self::MUTED,
                        'buttonBg' => self::BLUE,
                        'buttonText' => '#FFFFFF',
                    ],
                ]),
            ]),
        ], self::PALE, [0, 0, 0, 0], ['contentWidthPreset' => 'full']);
    }

    private static function projectJourneySection(): array
    {
        return self::section('project-journey', [
            self::column('gallery', '50%', [
                self::widget('project-gallery', 'ImageCarousel', [
                    'images' => [
                        [
                            'imageSource' => 'url',
                            'image' => self::asset('commercial-refrigeration-range.jpeg'),
                            'url' => self::asset('commercial-refrigeration-range.jpeg'),
                            'alt' => 'Commercial refrigeration equipment planning',
                            'caption' => 'Equipment selected around real operating needs',
                        ],
                        [
                            'imageSource' => 'url',
                            'image' => self::asset('cold-chain-solutions-hero.jpeg'),
                            'url' => self::asset('cold-chain-solutions-hero.jpeg'),
                            'alt' => 'Cold-chain project installation',
                            'caption' => 'Coordinated supply, installation and handover',
                        ],
                        [
                            'imageSource' => 'url',
                            'image' => self::asset('customer-service-support.jpeg'),
                            'url' => self::asset('customer-service-support.jpeg'),
                            'alt' => 'Commercial refrigeration after-sales support',
                            'caption' => 'Responsive support after installation',
                        ],
                    ],
                ], [
                    'autoplay' => true,
                    'interval' => 4200,
                    'transitionDuration' => 550,
                    'showArrows' => true,
                    'showDots' => true,
                    'loop' => true,
                    'pauseOnHover' => true,
                    'objectFit' => 'cover',
                    'height' => 520,
                    'radius' => 28,
                ]),
            ], ['verticalAlign' => self::responsive('stretch')]),
            self::column('content', '50%', [
                self::cards(
                    'project-support',
                    'Complete project support',
                    'One team from site survey to after-sales support',
                    'A practical, coordinated process for commercial refrigeration and cold-chain projects.',
                    [
                        self::iconCard('ClipboardCheck', 'Site survey & consultation', 'We review capacity, temperature, space and workflow requirements.'),
                        self::iconCard('PanelsTopLeft', 'System planning', 'Equipment and layout are planned around the way your operation works.'),
                        self::iconCard('PackageCheck', 'Product supply', 'Suitable commercial equipment is sourced and prepared for delivery.'),
                        self::iconCard('Wrench', 'Professional installation', 'Installation is coordinated carefully for safe, reliable operation.'),
                        self::iconCard('BadgeCheck', 'Testing & handover', 'The system is checked and your team receives practical operating guidance.'),
                        self::iconCard('Headset', 'After-sales support', 'Maintenance guidance and responsive service continue after handover.'),
                    ],
                    2,
                    [
                        'cardBgColor' => 'transparent',
                        'cardBorderColor' => 'transparent',
                        'cardShadow' => 'none',
                        'cardPadding' => 8,
                        'titleColor' => '#FFFFFF',
                        'subtitleColor' => '#C7D6EE',
                        'eyebrowColor' => self::CYAN,
                        'itemTitleColor' => '#FFFFFF',
                        'itemTextColor' => '#C7D6EE',
                        'iconColor' => self::CYAN,
                        'mediaBgColor' => '#164A68',
                        'mediaPlacementByDevice' => self::responsive('left'),
                        'mediaAlignmentByDevice' => self::responsive('left'),
                        'imageWidthByDevice' => self::responsive(18),
                        'imageHeightByDevice' => self::responsive(44),
                        'equalHeight' => false,
                        'motionEnabled' => false,
                    ],
                ),
                self::button('discuss-project', 'Discuss Your Project', '/contact', '#FFFFFF', self::NAVY),
            ], [
                'widgetGap' => self::responsive(18),
                'verticalAlign' => self::responsive('center'),
            ]),
        ], self::NAVY, [32, 24, 32, 24], ['gap' => 0], false, [], 28);
    }

    private static function statistics(): array
    {
        $stats = [
            [10, '+', 'Years of experience'],
            [500, '+', 'Products and solutions'],
            [250, '+', 'Projects supported'],
            [24, '/7', 'Customer assistance'],
        ];
        $columns = [];

        foreach ($stats as $index => [$number, $suffix, $label]) {
            $columns[] = self::column("stat-{$index}", '25%', [
                self::widget("counter-{$index}", 'Counter', [
                    'start' => 0,
                    'end' => $number,
                    'prefix' => '',
                    'suffix' => $suffix,
                    'duration' => 1200,
                    'animate' => true,
                ], self::typography('#FFFFFF', 42, 800, 1.1, 'center')),
                self::text("label-{$index}", $label, '#C4DAE8', 14, 600, 1.5, 'center'),
            ]);
        }

        return self::section('statistics', $columns, self::CYAN, [52, 24, 52, 24], ['gap' => 18]);
    }

    private static function facilityVideo(): array
    {
        return self::section('facility-video', [
            self::column('facts', '48%', [
                self::heading('eyebrow', 'Built around your site', 'h3', self::CYAN, 13, 700),
                self::heading('title', 'From commercial space to cold-chain-ready operation', 'h2', '#FFFFFF', 38, 800),
                self::text('description', 'Every reliable cooling project starts with the space, workflow and operating conditions. See the type of commercial environment our planning process is designed to support.', '#D3E2EC', 16),
                self::cards('facts', '', '', '', [
                    self::iconCard('ScanSearch', 'Site requirements', ''),
                    self::iconCard('PanelsTopLeft', 'Equipment planning', ''),
                    self::iconCard('Wrench', 'Installation support', ''),
                ], 3, [
                    'itemGap' => 14,
                    'cardPadding' => 16,
                    'cardRadius' => 16,
                    'iconSize' => 21,
                    'mediaPadding' => 9,
                    'itemTitleSizeByDevice' => self::responsive(15, 15, 16),
                    'itemDescriptionSizeByDevice' => self::responsive(13, 13, 14),
                    'cardBgColor' => '#364F7E',
                    'cardBorderColor' => '#526A95',
                    'itemTitleColor' => '#FFFFFF',
                    'itemTextColor' => '#C7D9E5',
                    'iconColor' => '#7DE7F2',
                    'mediaBgColor' => '#3D5C8E',
                ]),
            ], ['verticalAlign' => self::responsive('center')]),
            self::column('video', '52%', [
                self::widget('video', 'Video', [
                    'sourceType' => 'direct',
                    'url' => 'https://videos.pexels.com/video-files/19912008/19912008-uhd_3840_2160_24fps.mp4',
                    'controls' => true,
                    'autoplay' => false,
                    'muted' => false,
                    'loop' => false,
                    'displayMode' => 'thumbnail',
                    'playbackMode' => 'modal',
                    'thumbnail' => self::asset('cold-chain-solutions-banner.jpeg'),
                    'thumbnailAlt' => 'Commercial facility prepared for cold-chain planning',
                    'autoThumbnail' => false,
                    'aspectRatio' => '16 / 9',
                    'width' => 100,
                    'widthByDevice' => self::responsive(100),
                ], ['video' => [
                    'aspectRatio' => '16 / 9',
                    'widthByDevice' => self::responsive(100),
                    'borderRadius' => 24,
                    'overlayColor' => '#061827',
                    'overlayOpacity' => 42,
                    'thumbnailBorderWidth' => 1,
                    'thumbnailBorderColor' => '#47708B',
                    'playButtonSizeByDevice' => self::responsive(78, 68, 58),
                    'playAnimation' => 'ripple',
                    'playButtonColor' => self::BLUE,
                    'playIconColor' => '#FFFFFF',
                    'playRingColor' => '#7DE7F2',
                ]]),
            ], ['verticalAlign' => self::responsive('center')]),
        ], '#243A68', [52, 24, 52, 24], ['gap' => 40]);
    }

    private static function blogSection(): array
    {
        return self::section('blog', [
            self::column('latest-articles', '100%', [
                self::widget('latest-articles', 'BlogArchive', [
                    'title' => 'Insights for better cold-chain decisions',
                    'subtitle' => 'Read practical guides about commercial refrigeration, equipment selection, maintenance and efficient cold-chain operations.',
                    'category' => '',
                    'postsPerPage' => 3,
                    'buttonLabel' => 'View All Articles',
                    'buttonLink' => '/blog',
                    'columnsDesktop' => 3,
                    'columnsTablet' => 2,
                    'columnsMobile' => 1,
                    'showFilters' => false,
                ], ['blogArchive' => [
                    'headingAlign' => 'center',
                    'titleSize' => 40,
                    'subtitleSize' => 16,
                    'titleColor' => self::INK,
                    'subtitleColor' => self::MUTED,
                    'cardGap' => 24,
                    'buttonAlignment' => 'center',
                    'buttonFontSize' => 14,
                    'buttonRadius' => 12,
                    'buttonBgColor' => self::BLUE,
                    'buttonHoverBgColor' => self::NAVY,
                    'buttonTextColor' => '#FFFFFF',
                ]]),
            ]),
        ], self::PALE, [64, 24, 64, 24]);
    }

    private static function businessHighlights(): array
    {
        $items = [
            ['quality', 'Quality', 'Quality without compromise', 'Reliable materials, careful selection and consistent performance.', 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1800&q=80'],
            ['design', 'Design', 'Planned around your operation', 'Capacity, temperature and workflow guide every recommendation.', 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1800&q=80'],
            ['efficiency', 'Efficiency', 'Performance with energy awareness', 'Equipment is matched to the real operating load and environment.', 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&w=1800&q=80'],
            ['installation', 'Installation', 'A clear path to commissioning', 'Site preparation, placement, testing and handover stay coordinated.', 'https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=1800&q=80'],
            ['support', 'Support', 'Help beyond delivery', 'Maintenance guidance and responsive technical support protect uptime.', 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1800&q=80'],
            ['trust', 'Trust', 'Long-term business relationships', 'Clear communication and practical recommendations build confidence.', 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1800&q=80'],
        ];

        return self::section('business-highlights', [
            self::column('highlights', '100%', [
                self::widget('highlights', 'BusinessHighlights', [
                    'centerLabel' => 'Our Strengths',
                    'items' => array_map(fn (array $item): array => [
                        'id' => "business-highlight-{$item[0]}",
                        'label' => $item[1],
                        'title' => $item[2],
                        'description' => $item[3],
                        'backgroundImage' => $item[4],
                    ], $items),
                ], ['businessHighlights' => [
                    'autoRotate' => true,
                    'autoRotateInterval' => 5,
                    'heightByDevice' => self::responsive(620, 560, 520),
                    'maxWidth' => 1240,
                    'circleSize' => 460,
                    'backgroundColor' => self::NAVY,
                    'overlayColor' => '#020C14',
                    'overlayOpacity' => 62,
                    'segmentColor' => '#6A8294',
                    'segmentOpacity' => 48,
                    'activeSegmentColor' => self::BLUE,
                    'activeSegmentOpacity' => 92,
                    'segmentGap' => 5,
                    'segmentBorderWidth' => 1.5,
                    'segmentBorderColor' => '#D5E4EE',
                    'segmentTextColor' => '#FFFFFF',
                    'centerColor' => '#FFFFFF',
                    'centerTextColor' => self::INK,
                    'accentColor' => '#7DE7F2',
                    'titleColor' => '#FFFFFF',
                    'descriptionColor' => '#D5E4EE',
                ]]),
            ]),
        ], self::NAVY, [0, 0, 0, 0], ['contentWidthPreset' => 'full']);
    }

    private static function faqSection(): array
    {
        return self::section('faq', [
            self::column('faq', '100%', [self::faqWidget()]),
        ], self::PALE, [88, 24, 88, 24]);
    }

    /** @return array<int, array<string, mixed>> */
    private static function aboutPage(): array
    {
        return [
            self::aboutSection(),
            self::moduleCollection('about-projects', 'BusinessShowcaseProjects', [
                'eyebrow' => 'Projects gallery',
                'title' => 'Selected commercial cooling projects',
                'subtitle' => 'Explore cold rooms, refrigeration installations and equipment solutions delivered for different business environments.',
                'featuredOnly' => false,
                'limit' => 6,
                'buttonText' => 'View All Projects',
                'buttonLink' => '/projects',
            ], 3, [
                'sectionPaddingByDevice' => self::responsive(
                    ['top' => 68, 'bottom' => 68],
                    ['top' => 56, 'bottom' => 56],
                    ['top' => 44, 'bottom' => 44],
                ),
            ]),
            self::moduleCollection('about-clients', 'BusinessShowcaseClients', [
                'eyebrow' => 'Our clients',
                'title' => 'Businesses and partners we support',
                'subtitle' => 'Organizations connected through commercial equipment, project delivery and technical support.',
                'relationship' => 'all',
                'featuredOnly' => false,
                'limit' => 12,
                'buttonText' => 'View All Clients',
                'buttonLink' => '/clients',
            ], 6, [
                'displayStyle' => 'logo-wall',
                'showName' => true,
                'showDescription' => false,
                'logoSize' => 'medium',
                'columnsByDevice' => self::responsive(6, 3, 2),
                'sectionPaddingByDevice' => self::responsive(
                    ['top' => 56, 'bottom' => 56],
                    ['top' => 48, 'bottom' => 48],
                    ['top' => 40, 'bottom' => 40],
                ),
            ]),
            self::contactSection('about-contact'),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private static function solutionsPage(): array
    {
        return [
            self::pageHero('Commercial solutions', 'Cooling systems planned around real business needs', 'From individual equipment to complete cold rooms, explore solutions for food service, retail, hospitality and storage.'),
            self::moduleCollection('solution-services', 'BusinessShowcaseServices', [
                'eyebrow' => 'What we do',
                'title' => 'Support across the full project',
                'subtitle' => 'Planning, equipment supply, installation, commissioning and maintenance.',
                'featuredOnly' => false,
                'limit' => 9,
                'buttonText' => 'View All Services',
                'buttonLink' => '/services',
            ], 3),
            self::categorySection(),
            self::cardsSection('industries', 'Where we help', 'Solutions for different commercial environments', '', [
                self::iconCard('Hotel', 'Hotels & restaurants', 'Ice, preparation and storage equipment for busy hospitality operations.'),
                self::iconCard('ShoppingCart', 'Supermarkets & retail', 'Display refrigeration and frozen storage designed around merchandising.'),
                self::iconCard('Warehouse', 'Food storage & logistics', 'Cold rooms and temperature-controlled capacity for handling and distribution.'),
                self::iconCard('Factory', 'Food production', 'Rapid chilling, process cooling and dependable ingredient storage.'),
            ], 4, '#FFFFFF'),
            self::cardsSection('process', 'Project process', 'A clear route from requirement to handover', '', [
                self::iconCard('MessageSquareText', '1. Share the requirement', 'Tell us the product, capacity, temperature and site information.'),
                self::iconCard('Ruler', '2. Review and plan', 'The team confirms suitable equipment, layout and utility needs.'),
                self::iconCard('PackageCheck', '3. Supply and install', 'Delivery, placement and installation are coordinated for the site.'),
                self::iconCard('CircleCheckBig', '4. Test and hand over', 'Operation is checked and the customer receives practical guidance.'),
            ], 4),
            self::moduleCollection('solution-products', 'BusinessShowcaseProducts', [
                'eyebrow' => 'Recommended equipment',
                'title' => 'Explore commercial products',
                'subtitle' => 'Compare product details and contact the company directly for availability and price.',
                'featuredOnly' => true,
                'limit' => 8,
                'buttonText' => 'View All Products',
                'buttonLink' => '/products',
            ], 4, [
                'showPrice' => false,
                'showDetails' => false,
            ]),
            self::faqSection(),
            self::cta('solutions-cta', 'Need a tailored recommendation?', 'Send the capacity, temperature and space details for a practical product or project recommendation.'),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private static function blogPage(): array
    {
        return [
            self::section('blog-archive', [
                self::column('articles', '100%', [
                    self::widget('articles', 'BlogArchive', [
                        'title' => 'Insights & guides',
                        'subtitle' => 'Practical equipment guidance, cold-chain planning ideas and useful advice for commercial refrigeration operations.',
                        'category' => '',
                        'postsPerPage' => 9,
                        'buttonLabel' => '',
                        'buttonLink' => '',
                        'columnsDesktop' => 3,
                        'columnsTablet' => 2,
                        'columnsMobile' => 1,
                        'showFilters' => true,
                    ], ['blogArchive' => [
                        'headingAlign' => 'left',
                        'titleSize' => 40,
                        'subtitleSize' => 16,
                        'titleColor' => self::INK,
                        'subtitleColor' => self::MUTED,
                        'cardGap' => 24,
                    ]]),
                ]),
            ], self::PALE, [56, 24, 80, 24]),
            self::cta(
                'blog-cta',
                'Need advice for a product or project?',
                'Share your capacity, temperature and site requirements for a practical recommendation.',
            ),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private static function contactPage(): array
    {
        return [
            self::pageHero('Contact us', 'Talk directly with the company', 'Ask about a product, request a project consultation or get support for an existing installation.'),
            self::cardsSection('contact-options', 'Choose the easiest channel', 'Sales, projects and support in one place', '', [
                self::iconCard('MessageCircle', 'WhatsApp', 'Fast product and project enquiries using the number saved in General Settings.'),
                self::iconCard('Phone', 'Phone', 'Speak with the team during normal business hours.'),
                self::iconCard('Mail', 'Email', 'Send specifications, site details or other documents for review.'),
            ], 3, '#FFFFFF'),
            self::contactSection('contact-form'),
            self::faqSection(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private static function privacyPolicyPage(): array
    {
        $html = <<<'HTML'
<p><strong>Last updated: August 2026</strong></p>
<p>TrustCool Cold Chain Solution Ltd respects the privacy of customers, website visitors and business contacts. This policy explains the information we collect through this website and how it is used.</p>
<h2>Information we collect</h2>
<p>When you submit a contact form, request product information or contact us through a website link, we may receive your name, email address, phone or WhatsApp number, company details and the information included in your enquiry.</p>
<p>The website may also collect limited technical information such as IP address, browser type, device information and visited pages for security, performance and analytics purposes.</p>
<h2>How we use information</h2>
<ul><li>Respond to product, service and project enquiries.</li><li>Prepare quotations or recommendations requested by you.</li><li>Coordinate delivery, installation or after-sales support.</li><li>Protect the website from abuse, fraud and security threats.</li><li>Improve website content and customer experience.</li></ul>
<h2>Sharing and retention</h2>
<p>We do not sell personal information. Information may be shared with authorized employees, service providers or project partners only when reasonably required to respond to your request or deliver an agreed service. We retain information only for as long as necessary for business, support, legal or security purposes.</p>
<h2>Cookies and external services</h2>
<p>The website may use essential cookies and privacy-respecting analytics. Links to WhatsApp, social media or other websites are governed by those providers' own privacy policies.</p>
<h2>Your choices</h2>
<p>You may ask us to correct or delete personal information, subject to legal and operational retention requirements. You may also choose not to submit an online form and contact the company by phone or email instead.</p>
<h2>Contact</h2>
<p>For a privacy question, use the details on the <a href="/contact">Contact page</a>. We may update this policy when website features or legal requirements change.</p>
HTML;

        return self::legalPage(
            'Privacy policy',
            'How we handle website and enquiry information',
            'A clear overview of the information collected through this website and the choices available to visitors.',
            'Privacy built around direct business communication',
            'We collect only the details needed to respond to enquiries, provide requested support and operate the website securely.',
            'hero-commercial-kitchen.jpeg',
            $html,
        );
    }

    /** @return array<int, array<string, mixed>> */
    private static function termsPage(): array
    {
        $html = <<<'HTML'
<p><strong>Last updated: August 2026</strong></p>
<p>These terms apply to the use of the TrustCool Cold Chain Solution Ltd website. By continuing to use the website, you agree to use it lawfully and in accordance with these terms.</p>
<h2>Product catalogue purpose</h2>
<p>This website is a business showcase and product catalogue. It does not provide online ordering or online payment. Product availability, specification, configuration, delivery time and price must be confirmed directly with the company.</p>
<h2>Information and specifications</h2>
<p>We aim to keep website information accurate and useful. Product photographs may show optional configurations, and manufacturers may update specifications without notice. Website content is general information and does not replace a written quotation, technical proposal or signed agreement.</p>
<h2>Enquiries and quotations</h2>
<p>Submitting an enquiry does not create a purchase contract. A quotation becomes binding only according to its stated validity, scope, payment, delivery, warranty and other conditions. Site preparation, utilities and access requirements should be confirmed before delivery or installation.</p>
<h2>Acceptable use</h2>
<ul><li>Do not attempt to disrupt, damage or gain unauthorized access to the website.</li><li>Do not submit malicious code, misleading information or unlawful content.</li><li>Do not reproduce website branding, photographs or content for commercial use without permission.</li></ul>
<h2>External links</h2>
<p>Links to WhatsApp, social media and third-party websites are provided for convenience. We are not responsible for the availability, content or privacy practices of third-party services.</p>
<h2>Liability and changes</h2>
<p>To the extent permitted by applicable law, the company is not responsible for indirect loss caused by reliance on general website information or temporary website unavailability. We may update these terms when the website, services or legal requirements change.</p>
<h2>Contact</h2>
<p>For questions about a product, project or these terms, use the details on the <a href="/contact">Contact page</a>.</p>
HTML;

        return self::legalPage(
            'Website terms',
            'Clear terms for using our business website',
            'Understand the role of this catalogue, how quotations work and the responsibilities that apply when using the website.',
            'A catalogue designed for informed enquiries',
            'Products are presented for comparison and direct consultation. Final specifications, availability and commercial terms are confirmed in writing.',
            'hero-supermarket-refrigeration.jpeg',
            $html,
        );
    }

    /** @return array<int, array<string, mixed>> */
    private static function legalPage(
        string $eyebrow,
        string $title,
        string $description,
        string $introTitle,
        string $introDescription,
        string $image,
        string $html,
    ): array {
        return [
            self::pageHero($eyebrow, $title, $description),
            self::section('legal-intro', [
                self::column('intro', '100%', [
                    self::widget('intro', 'ContentMedia', [
                        'eyebrow' => 'TrustCool website information',
                        'headingTag' => 'h2',
                        'title' => $introTitle,
                        'description' => $introDescription,
                        'buttonText' => '',
                        'buttonLink' => '',
                        'mediaSource' => 'image',
                        'image' => self::asset($image),
                        'mediaPosition' => 'right',
                        'imageObjectFit' => 'cover',
                        'imageHeight' => 360,
                        'imageRadius' => 22,
                    ], ['contentMedia' => [
                        'contentAlign' => 'left',
                        'maxWidth' => 1100,
                        'contentWidth' => 680,
                        'gap' => 48,
                        'verticalPadding' => 0,
                        'titleSize' => 38,
                        'descriptionSize' => 16,
                        'eyebrowColor' => self::CYAN,
                        'titleColor' => self::INK,
                        'descriptionColor' => self::MUTED,
                    ]]),
                ]),
            ], '#FFFFFF', [72, 24, 56, 24], ['width' => '1100px']),
            self::section('legal-content', [
                self::column('article', '100%', [
                    self::widget('article', 'TextEditor', ['html' => $html], self::typography(self::INK, 16, 400, 1.8)),
                ]),
            ], self::PALE, [64, 24, 80, 24], ['width' => '900px']),
            self::cta('legal-contact', 'Need clarification?', 'Contact the company directly if you have a question about this website or an enquiry you submitted.'),
        ];
    }

    private static function pageHero(string $eyebrow, string $title, string $description): array
    {
        return self::section('hero', [
            self::column('hero-content', '100%', [
                self::heading('eyebrow', $eyebrow, 'h3', '#7DE7F2', 13, 700, 'center'),
                self::heading('title', $title, 'h1', '#FFFFFF', 52, 800, 'center'),
                self::text('description', $description, '#D3E2EC', 18, 400, 1.7, 'center'),
            ]),
        ], self::NAVY, [110, 24, 88, 24]);
    }

    private static function contactSection(string $key): array
    {
        $site = site_settings('site_settings', [], null, true);
        $site = is_array($site) ? $site : [];
        $phone = trim((string) ($site['phone'] ?? ''));
        $whatsapp = trim((string) ($site['whatsapp_number'] ?? ''));
        $email = trim((string) (($site['sales_email'] ?? '') ?: ($site['contact_email'] ?? '') ?: ($site['support_email'] ?? '')));

        return self::section($key, [
            self::column('contact-copy', '47%', [
                self::heading('eyebrow', 'START YOUR ENQUIRY', 'h3', '#7DE7F2', 13, 700),
                self::heading('title', 'Get the right cooling solution today.', 'h2', '#FFFFFF', 48, 800),
                self::text('description', 'Tell us what you need for your kitchen, retail space, cold room or production facility. Our team will respond with a clear, practical next step.', '#C9DCE9', 17),
                self::widget('contact-links', 'Link', ['items' => array_values(array_filter([
                    $phone !== '' ? self::linkItem('phone', 'Phone', $phone, $phone) : null,
                    $whatsapp !== '' ? self::linkItem('whatsapp', 'WhatsApp', 'Chat with our sales team', $whatsapp) : null,
                    $email !== '' ? self::linkItem('email', 'Email', $email, $email) : null,
                ]))], [
                    'alignment' => self::responsive('left'),
                    'link' => [
                        'orientation' => 'vertical',
                        'showLinkArrow' => true,
                        'itemGap' => 12,
                        'contentGap' => 14,
                        'iconBoxSize' => 52,
                        'iconSize' => 19,
                        'iconBoxRadius' => 15,
                        'iconBoxBorderWidth' => 1,
                        'iconColor' => '#FFFFFF',
                        'iconBackground' => '#173B73',
                        'iconBorderColor' => '#4A6D9E',
                        'typeLabelSize' => 12,
                        'typeLabelColor' => '#9EBBD0',
                        'fontSize' => 16,
                        'textColor' => '#FFFFFF',
                    ],
                ]),
            ]),
            self::column('contact-form', '53%', [self::contactForm()], ['verticalAlign' => self::responsive('center')]),
        ], self::NAVY, [82, 24, 82, 24], ['gap' => 58], false, [
            'cssId' => 'contact',
            'background' => [
                'type' => 'gradient',
                'gradient' => [
                    'type' => 'linear',
                    'angle' => 135,
                    'colors' => [
                        ['color' => '#061A3D', 'stop' => 0],
                        ['color' => '#082F65', 'stop' => 58],
                        ['color' => '#064D76', 'stop' => 100],
                    ],
                ],
            ],
        ]);
    }

    private static function contactForm(): array
    {
        return self::widget('form', 'ContactForm', [
            'title' => 'Tell us about your requirement',
            'subtitle' => 'Share a few details and the company will contact you with the next step.',
            'fields' => [
                ['id' => 'name_field', 'key' => 'full_name', 'type' => 'text', 'label' => 'Full Name', 'placeholder' => 'Your full name', 'required' => true, 'width' => 50, 'options' => ''],
                ['id' => 'email_field', 'key' => 'email', 'type' => 'email', 'label' => 'Email', 'placeholder' => 'you@example.com', 'required' => true, 'width' => 50, 'options' => ''],
                ['id' => 'phone_field', 'key' => 'phone_whats_app', 'type' => 'tel', 'label' => 'Phone / WhatsApp', 'placeholder' => 'Your contact number', 'required' => true, 'width' => 50, 'options' => ''],
                ['id' => 'interest_field', 'key' => 'enquiry_type', 'type' => 'select', 'label' => 'Enquiry Type', 'placeholder' => 'Select enquiry type', 'required' => true, 'width' => 50, 'options' => 'Product information, Cold room project, Installation, Maintenance and support, Other'],
                ['id' => 'message_field', 'key' => 'requirement', 'type' => 'textarea', 'label' => 'Requirement', 'placeholder' => 'Tell us about the product, capacity, temperature or site...', 'required' => true, 'width' => 100, 'options' => ''],
            ],
            'submitText' => 'Send Enquiry',
            'successMessage' => 'Thank you. The company will contact you shortly.',
            'privacyNote' => 'Your details are kept private and used only to respond to this enquiry.',
            'submitAction' => 'store',
            'crmLeadHandling' => 'default',
            'recipientEmail' => '',
            'emailSubject' => 'New Business Showcase Enquiry',
        ], [
            'formMaxWidth' => 760,
            'formAlign' => 'center',
            'panelPaddingByDevice' => self::responsive(32, 26, 20),
            'panelRadius' => 24,
            'panelShadow' => 'medium',
            'panelBg' => '#FFFFFF',
            'panelBorderColor' => '#D7E4EC',
            'headingAlign' => 'left',
            'titleSizeByDevice' => self::responsive(26, 24, 22),
            'subtitleSizeByDevice' => self::responsive(14, 14, 13),
            'titleColor' => self::INK,
            'subtitleColor' => self::MUTED,
            'fieldGap' => 14,
            'inputHeight' => 50,
            'textareaHeight' => 130,
            'radius' => 12,
            'buttonAlign' => 'center',
            'buttonWidthMode' => 'full',
            'buttonHeight' => 52,
            'buttonRadius' => 12,
            'buttonBg' => self::BLUE,
            'buttonHoverBg' => '#056AA4',
            'buttonTextColor' => '#FFFFFF',
            'focusColor' => self::CYAN,
        ]);
    }

    private static function faqWidget(): array
    {
        return self::widget('questions', 'Accordion', [
            'sourceMode' => 'manual',
            'eyebrow' => 'Frequently asked questions',
            'title' => 'Helpful answers before you enquire',
            'subtitle' => '',
            'searchPlaceholder' => 'Search questions...',
            'items' => [
                ['title' => 'How do I choose the right commercial refrigerator?', 'content' => 'Share the required capacity, temperature, available space, power supply and daily usage. The company can recommend suitable options.'],
                ['title' => 'Can you design and install a complete cold room?', 'content' => 'Yes. Cold-room support can include requirement review, capacity planning, equipment selection, insulated panels, installation and commissioning.'],
                ['title' => 'Why are prices not shown for every product?', 'content' => 'Commercial equipment prices can depend on model, capacity, configuration, delivery and installation. Contact the company for a current quotation.'],
                ['title' => 'Is online ordering or payment available?', 'content' => 'No. This website is a product catalogue and business showcase. Customers contact the company directly to discuss products and projects.'],
                ['title' => 'Can I request maintenance or technical support?', 'content' => 'Yes. Use the contact form or company contact details and include the product model, issue and installation location.'],
            ],
        ], [
            'openFirst' => true,
            'allowMultiple' => false,
            'showSearch' => false,
            'iconType' => 'plus',
            'iconPosition' => 'right',
            'itemGap' => 12,
            'radius' => 16,
            'maxWidth' => 920,
            'paddingY' => 16,
            'headingAlign' => 'center',
            'headingSize' => 42,
            'eyebrowColor' => self::CYAN,
            'headingColor' => self::INK,
            'headerBg' => '#FFFFFF',
            'openBackground' => '#FFFFFF',
            'questionColor' => self::INK,
            'activeQuestionColor' => self::BLUE,
            'contentColor' => self::MUTED,
            'borderColor' => '#D7E4EC',
            'activeBorderColor' => '#78CFE2',
            'iconColor' => self::BLUE,
            'iconBackground' => '#E7F5FA',
            'activeIconColor' => '#FFFFFF',
            'activeIconBackground' => self::BLUE,
            'showBorder' => true,
            'showShadow' => true,
        ]);
    }

    private static function cta(string $key, string $title, string $description): array
    {
        return self::section($key, [
            self::column('message', '68%', [
                self::heading('title', $title, 'h2', '#FFFFFF', 36, 800),
                self::text('description', $description, '#D3E2EC', 16),
            ]),
            self::column('action', '32%', [
                self::button('contact', 'Contact the Company', '/contact', self::CYAN, '#FFFFFF'),
            ], ['verticalAlign' => self::responsive('center'), 'horizontalAlign' => self::responsive('right', 'right', 'left')]),
        ], self::NAVY, [48, 24, 48, 24], ['gap' => 24], false, [], 22);
    }

    private static function moduleCollection(
        string $key,
        string $type,
        array $content,
        int $columns,
        array $settings = [],
    ): array {
        $usesCompactShowcaseCards = in_array($type, [
            'BusinessShowcaseCategories',
            'BusinessShowcaseProjects',
            'BusinessShowcaseServices',
        ], true);
        $usesConfigurableSlider = in_array($type, [
            'BusinessShowcaseCategories',
            'BusinessShowcaseProducts',
            'BusinessShowcaseServices',
        ], true);

        return self::section($key, [
            self::column('collection', '100%', [
                self::widget('collection', $type, $content, [
                    'columnsByDevice' => self::responsive($columns, min($columns, 2), $usesCompactShowcaseCards ? 2 : 1),
                    ...($usesConfigurableSlider ? [
                        'displayMode' => 'slider',
                        'showSliderArrows' => true,
                        'sliderArrowPosition' => 'sides',
                    ] : []),
                    'headingAlignment' => 'left',
                    'cardTitleSizeByDevice' => self::responsive(17, 16, 14),
                    'cardTitleWeight' => 500,
                    'showDescription' => true,
                    'showRating' => true,
                    'showPrice' => true,
                    'showNumber' => true,
                    'showDate' => true,
                    'background' => ['type' => 'color', 'color' => 'transparent'],
                    ...$settings,
                ], 'module', 'business-showcase'),
            ]),
        // Business Showcase collection widgets provide their own responsive
        // vertical spacing. Keep only the builder's horizontal gutter here so
        // adjacent sections do not end up with stacked top/bottom padding.
        ], '#FFFFFF', [0, 24, 0, 24]);
    }

    /** @param array<int, array<string, mixed>> $items */
    private static function cardsSection(
        string $key,
        string $eyebrow,
        string $title,
        string $subtitle,
        array $items,
        int $columns,
        string $background = self::PALE,
        array $overrides = [],
        array $padding = [88, 24, 88, 24],
    ): array {
        return self::section($key, [
            self::column('cards', '100%', [self::cards('cards', $eyebrow, $title, $subtitle, $items, $columns, $overrides)]),
        ], $background, $padding);
    }

    /** @param array<int, array<string, mixed>> $items */
    private static function cards(
        string $key,
        string $eyebrow,
        string $title,
        string $subtitle,
        array $items,
        int $columns,
        array $overrides = [],
    ): array {
        return self::widget($key, 'Cards', [
            'eyebrow' => $eyebrow,
            'title' => $title,
            'subtitle' => $subtitle,
            'descriptionFormat' => 'text',
            'items' => $items,
        ], ['cards' => [
            'displayAs' => 'grid',
            'columnsByDevice' => self::responsive($columns, min($columns, 2), 1),
            'itemGap' => 20,
            'mediaPlacementByDevice' => self::responsive('top'),
            'mediaAlignmentByDevice' => self::responsive('left'),
            'imageWidthByDevice' => self::responsive(48),
            'imageHeightByDevice' => self::responsive(58, 54, 50),
            'imageHeightMode' => 'fixed',
            'imageObjectFit' => 'cover',
            'iconSize' => 25,
            'mediaPadding' => 12,
            'mediaRadius' => 14,
            'headingAlign' => 'left',
            'cardAlign' => 'left',
            'cardRadius' => 20,
            'cardShadow' => 'soft',
            'cardPadding' => 24,
            'cardBgColor' => '#FFFFFF',
            'cardBorderColor' => '#D7E4EC',
            'titleColor' => self::INK,
            'subtitleColor' => self::MUTED,
            'eyebrowColor' => self::CYAN,
            'itemTitleColor' => self::INK,
            'itemTextColor' => self::MUTED,
            'iconColor' => self::BLUE,
            'mediaBgColor' => '#E7F5FA',
            'cardLinkMode' => 'button',
            'buttonBgColor' => self::BLUE,
            'buttonTextColor' => '#FFFFFF',
            'buttonRadius' => 10,
            'equalHeight' => true,
            'motionEnabled' => true,
            'hoverEffect' => 'lift',
            ...$overrides,
        ]]);
    }

    /** @return array<string, mixed> */
    private static function iconCard(string $icon, string $title, string $description): array
    {
        return ['imageSource' => 'icon', 'image' => $icon, 'title' => $title, 'description' => $description];
    }

    /** @param array<int, array<string, mixed>> $columns */
    private static function section(
        string $key,
        array $columns,
        string $background,
        array $padding,
        array $layout = [],
        bool $homeVersioned = false,
        array $settings = [],
        int $radius = 0,
    ): array {
        $content = [
            '_business_showcase_page_version' => self::PAGE_VERSION,
            'layout' => [
                'columns' => count($columns),
                'widthMode' => 'full',
                'contentWidthPreset' => 'default',
                'width' => '1240px',
                'gap' => 20,
                'align' => 'center',
                ...$layout,
            ],
            'columns' => $columns,
        ];

        if ($homeVersioned || self::$page === 'business-showcase-home') {
            $content['_business_showcase_home_version'] = self::HOME_VERSION;
        }

        return [
            'id' => self::$page."-{$key}",
            'widget_type' => 'SectionLayout',
            'type' => 'SectionLayout',
            'content' => $content,
            'settings' => [
                'background' => ['type' => 'color', 'color' => $background],
                'padding' => self::spacing(...$padding),
                'margin' => self::spacing(0, 0, 0, 0),
                'borderRadius' => self::radius($radius),
                ...$settings,
            ],
            'layout' => $content['layout'],
            'columns' => $columns,
            'isActive' => true,
        ];
    }

    /** @param array<int, array<string, mixed>> $widgets */
    private static function column(string $key, string $desktopWidth, array $widgets, array $settings = []): array
    {
        $sequence = ++self::$columnSequence;

        return [
            'id' => self::$page."-column-{$sequence}-{$key}",
            'width' => self::responsive($desktopWidth, $desktopWidth === '100%' ? '100%' : '50%', '100%'),
            'widgets' => $widgets,
            'settings' => [
                'horizontalAlign' => self::responsive('stretch'),
                'widgetGap' => self::responsive(16),
                ...$settings,
            ],
        ];
    }

    private static function widget(
        string $key,
        string $type,
        array $content,
        array $settings = [],
        string $source = 'core',
        string $moduleKey = 'core',
    ): array {
        $sequence = ++self::$widgetSequence;

        return [
            'id' => self::$page."-widget-{$sequence}-{$key}",
            'type' => $type,
            'source' => $source,
            'moduleKey' => $moduleKey,
            'addonKey' => '',
            'content' => $content,
            'settings' => $settings,
            'isActive' => true,
        ];
    }

    private static function heading(
        string $key,
        string $text,
        string $tag,
        string $color,
        int $size,
        int $weight,
        string $alignment = 'left',
    ): array {
        return self::widget($key, 'Heading', ['text' => $text, 'tag' => $tag, 'link' => ''], self::typography($color, $size, $weight, 1.15, $alignment));
    }

    private static function text(
        string $key,
        string $text,
        string $color,
        int $size,
        int $weight = 400,
        float $lineHeight = 1.7,
        string $alignment = 'left',
    ): array {
        return self::widget($key, 'Text', ['text' => $text], self::typography($color, $size, $weight, $lineHeight, $alignment));
    }

    private static function button(string $key, string $text, string $url, string $background, string $color): array
    {
        return self::widget($key, 'Button', [
            'text' => $text,
            'url' => $url,
            'target' => '_self',
            'iconName' => 'ArrowRight',
            'iconPosition' => 'right',
        ], [
            'button' => [
                'fullWidth' => false,
                'buttonWidth' => 220,
                'buttonStyle' => 'filled',
                'buttonColor' => $background,
                'textColor' => $color,
                'hoverBgColor' => $background,
                'hoverTextColor' => $color,
            ],
            'alignment' => self::responsive('left'),
        ]);
    }

    /** @return array<string, mixed> */
    private static function linkItem(string $type, string $typeLabel, string $label, string $value): array
    {
        return [
            'id' => "contact-{$type}",
            'typeLabel' => $typeLabel,
            'label' => $label,
            'linkType' => $type,
            'value' => $value,
            'visualType' => 'icon',
            'image' => '',
            'iconName' => '',
            'openInNewTab' => $type === 'whatsapp',
            'nofollow' => false,
            'download' => false,
            'ariaLabel' => '',
            'title' => '',
        ];
    }

    /** @return array<string, mixed> */
    private static function typography(
        string $color,
        int $size,
        int $weight,
        float $lineHeight,
        string $alignment = 'left',
    ): array {
        return [
            'textControl' => ['color' => $color],
            'fontStyle' => ['fontSize' => $size, 'fontWeight' => $weight, 'lineHeight' => $lineHeight],
            'alignment' => self::responsive($alignment),
        ];
    }

    /** @return array<string, mixed> */
    private static function responsive(mixed $desktop, mixed $tablet = null, mixed $mobile = null): array
    {
        return ['desktop' => $desktop, 'tablet' => $tablet ?? $desktop, 'mobile' => $mobile ?? $tablet ?? $desktop];
    }

    /** @return array<string, mixed> */
    private static function spacing(int $top, int $right, int $bottom, int $left): array
    {
        return [
            'desktop' => ['top' => "{$top}px", 'right' => "{$right}px", 'bottom' => "{$bottom}px", 'left' => "{$left}px"],
            'tablet' => ['top' => max(0, $top - 16).'px', 'right' => min($right, 20).'px', 'bottom' => max(0, $bottom - 16).'px', 'left' => min($left, 20).'px'],
            'mobile' => ['top' => max(0, $top - 28).'px', 'right' => min($right, 16).'px', 'bottom' => max(0, $bottom - 28).'px', 'left' => min($left, 16).'px'],
        ];
    }

    /** @return array<string, mixed> */
    private static function radius(int $value): array
    {
        return self::responsive([
            'topLeft' => "{$value}px",
            'topRight' => "{$value}px",
            'bottomRight' => "{$value}px",
            'bottomLeft' => "{$value}px",
        ]);
    }

    private static function asset(string $filename): string
    {
        return self::ASSET_BASE.'/'.ltrim($filename, '/');
    }
}
