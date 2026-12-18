<?php

namespace App\Support\Builder;

final class LayoutTemplateDefaults
{
    public const VERSION = 4;

    // A new site's starting contact details, the same ones SettingsSeeder gives it; the admin replaces them in the footer.
    private const CONTACT_PHONE = '+8801790-224045';

    private const CONTACT_EMAIL = 'hello@egenslab.com';

    private const CONTACT_ADDRESS = 'House 168/170, Road 02, Avenue 01, Mirpur DOHS, Dhaka, Bangladesh.';

    /** @return array<int, array<string, mixed>> */
    public static function header(array $menus = []): array
    {
        return [
            self::section('header-main', [
                self::column('logo', '18%', [
                    self::widget('logo', 'Logo', [
                        'logoSource' => 'branding',
                        'brandingKey' => 'main_logo',
                        'alt' => 'Site logo',
                        'link' => '/',
                    ], ['logo' => ['width' => 120, 'height' => 42, 'objectFit' => 'contain']]),
                ], ['verticalAlign' => self::responsive('center')]),
                self::column('navigation', '52%', [
                    self::menuWidget('primary-menu', '', false, $menus['primary'] ?? null),
                ], [
                    'verticalAlign' => self::responsive('center'),
                    'horizontalAlign' => self::responsive('center', 'start', 'start'),
                ]),
                self::column('language', '10%', [
                    self::widget('language-switcher', 'LanguageSwitcher', [
                        'display' => 'code',
                        'showIcon' => true,
                        'ariaLabel' => 'Change language',
                    ], [
                        'languageSwitcher' => [
                            'fontSize' => 14,
                            'fontWeight' => '600',
                            'textColor' => '#0a1e45',
                            'backgroundColor' => 'transparent',
                            'borderColor' => 'transparent',
                            'hoverColor' => '#007bff',
                            'paddingX' => 8,
                            'paddingY' => 8,
                            'borderRadius' => 999,
                        ],
                    ]),
                ], [
                    'verticalAlign' => self::responsive('center'),
                    'horizontalAlign' => self::responsive('center', 'end', 'start'),
                ]),
                self::column('actions', '20%', [
                    self::widget('primary-action', 'Button', [
                        'text' => 'Check Eligibility',
                        'url' => '/contact',
                        'target' => '_self',
                    ], [
                        'button' => [
                            'fullWidth' => false,
                            'buttonWidth' => 190,
                            'buttonStyle' => 'filled',
                            'buttonColor' => '#0a1e45',
                            'textColor' => '#ffffff',
                            'hoverBgColor' => '#007bff',
                            'hoverTextColor' => '#ffffff',
                        ],
                        'alignment' => self::responsive('right', 'right', 'left'),
                    ]),
                ], [
                    'verticalAlign' => self::responsive('center'),
                    'horizontalAlign' => self::responsive('end', 'end', 'start'),
                ]),
            ], '#ffffff', self::spacing(12, 24, 12, 24), 1180, 20),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public static function footer(array $menus = []): array
    {
        $background = '#edf6ff';

        return [
            self::section('footer-navigation', [
                self::column('brand', '34%', [
                    self::widget('footer-logo', 'Logo', [
                        'logoSource' => 'branding',
                        'brandingKey' => 'main_logo',
                        'alt' => 'Site logo',
                        'link' => '/',
                    ], ['logo' => ['width' => 120, 'height' => 44, 'objectFit' => 'contain']]),
                    self::widget('footer-intro', 'Heading', [
                        'text' => 'Do you have questions or want more information? Contact us now',
                        'tag' => 'h3',
                    ], self::typography('#0a1e45', 20, 700, 1.4)),
                    self::widget('footer-contact-links', 'Link', [
                        'items' => [
                            self::linkItem('footer-phone', 'phone', self::CONTACT_PHONE, str_replace('-', '', self::CONTACT_PHONE)),
                            self::linkItem('footer-email', 'email', self::CONTACT_EMAIL, self::CONTACT_EMAIL),
                        ],
                    ], [
                        'alignment' => self::responsive('left'),
                        'link' => [
                            'orientation' => 'vertical',
                            'showLinkArrow' => false,
                            'itemGap' => 4,
                            'contentGap' => 14,
                            'itemMinWidth' => 0,
                            'iconBoxSize' => 44,
                            'iconSize' => 18,
                            'iconBoxRadius' => 999,
                            'iconBoxBorderWidth' => 0,
                            'iconColor' => '#087cf0',
                            'iconBackground' => '#ffffff',
                            'iconBorderColor' => 'transparent',
                            'typeLabelSize' => 12,
                            'typeLabelColor' => '#5c6b86',
                            'fontSize' => 17,
                            'fontWeight' => 700,
                            'textColor' => '#0a1e45',
                        ],
                    ]),
                ], ['widgetGap' => self::responsive(18)]),
                self::column('quick-links', '22%', [self::menuWidget('quick-menu', 'Quick Links', true, $menus['quick'] ?? null)]),
                self::column('services', '22%', [self::menuWidget('services-menu', 'Customer Service', true, $menus['services'] ?? null)]),
                self::column('destinations', '22%', [self::menuWidget('destinations-menu', 'Shop by Category', true, $menus['destinations'] ?? null)]),
            ], $background, self::spacing(56, 24, 36, 24), 1180, 32),
            self::section('footer-offices', [
                self::column('offices', '100%', [
                    self::widget('office-cards', 'Cards', [
                        'title' => 'Visit Our Store',
                        'subtitle' => '',
                        'descriptionFormat' => 'text',
                        'items' => [
                            [
                                'imageSource' => 'icon',
                                'image' => 'MapPin',
                                'title' => 'Head Office',
                                'description' => self::CONTACT_ADDRESS,
                                'customFields' => [
                                    ['label' => '', 'value' => self::CONTACT_PHONE],
                                    ['label' => '', 'value' => self::CONTACT_EMAIL],
                                ],
                            ],
                        ],
                    ], [
                        'cards' => [
                            'displayAs' => 'grid',
                            'columnsByDevice' => ['desktop' => 3, 'tablet' => 2, 'mobile' => 1],
                            'itemGap' => 20,
                            'cardPadding' => 24,
                            'cardRadius' => 18,
                            'cardShadow' => 'soft',
                            'cardBgColor' => '#ffffff',
                            'cardBorderColor' => '#dbe7f5',
                            'mediaPlacementByDevice' => self::responsive('left'),
                            'mediaAlignmentByDevice' => self::responsive('left'),
                            'imageWidthByDevice' => self::responsive(20),
                            'imageHeightByDevice' => self::responsive(44),
                            'imageHeightMode' => 'fixed',
                            'iconSize' => 18,
                            'mediaPadding' => 10,
                            'mediaRadius' => 14,
                            'titleColor' => '#0a1e45',
                            'itemTitleColor' => '#0a1e45',
                            'itemTextColor' => '#5c6b86',
                            'iconColor' => '#087cf0',
                            'mediaBgColor' => '#eff6ff',
                        ],
                    ]),
                ]),
            ], $background, self::spacing(16, 24, 44, 24), 1180, 0),
            self::section('footer-disclaimer', [
                self::column('disclaimer', '100%', [
                    self::widget('disclaimer-title', 'Heading', [
                        'text' => 'Shop with confidence',
                        'tag' => 'h4',
                    ], self::typography('#0a1e45', 15, 700, 1.4)),
                    self::widget('disclaimer-copy', 'Text', [
                        'text' => 'Product images are for illustration; colours may vary slightly by screen. Prices, stock and offers can change without notice and are confirmed at checkout. Eligible items can be returned or exchanged under our return policy. For help with an order, contact our customer service team.',
                    ], self::typography('#5c6b86', 12, 400, 1.7)),
                ], ['widgetGap' => self::responsive(10)]),
            ], $background, self::spacing(28, 24, 28, 24), 1180, 0),
            self::section('footer-bottom', [
                self::column('copyright', '62%', [
                    self::widget('copyright-text', 'Text', [
                        'text' => 'Copyright © 2026. All rights reserved.',
                    ], self::typography('#5c6b86', 14, 400, 1.5)),
                    self::menuWidget('legal-menu', '', false, $menus['legal'] ?? null),
                ], [
                    'verticalAlign' => self::responsive('center'),
                    'horizontalAlign' => self::responsive('start'),
                    'widgetGap' => self::responsive(6),
                ]),
                self::column('payments', '38%', [
                    self::widget('payment-methods', 'Text', [
                        'text' => 'Secure payments · Visa · Mastercard · Apple Pay · Google Pay',
                    ], self::typography('#5c6b86', 12, 600, 1.5, 'right')),
                ], [
                    'verticalAlign' => self::responsive('center'),
                    'horizontalAlign' => self::responsive('end', 'end', 'start'),
                ]),
            ], $background, self::spacing(22, 24, 28, 24), 1180, 20),
        ];
    }

    /** @param array<int, array<string, mixed>> $columns */
    private static function section(string $key, array $columns, string $background, array $padding, int $width, int $gap): array
    {
        return [
            'id' => "layout-template-{$key}",
            '_layout_template_version' => self::VERSION,
            'isActive' => true,
            'layout' => [
                'columns' => count($columns),
                'widthMode' => 'full',
                'width' => self::responsive("{$width}px", '100%', '100%'),
                'gap' => self::responsive($gap, min($gap, 20), 12),
                'align' => self::responsive('center'),
            ],
            'columns' => $columns,
            'settings' => [
                'background' => ['type' => 'color', 'color' => $background],
                'padding' => $padding,
                'margin' => self::spacing(0, 0, 0, 0),
            ],
        ];
    }

    /** @param array<int, array<string, mixed>> $widgets */
    private static function column(string $key, string $desktopWidth, array $widgets, array $settings = []): array
    {
        return [
            'id' => "layout-template-column-{$key}",
            'width' => self::responsive($desktopWidth, '50%', '100%'),
            'widgets' => $widgets,
            'settings' => $settings,
        ];
    }

    private static function menuWidget(
        string $key,
        string $label,
        bool $vertical = false,
        int|string|null $menuId = null
    ): array {
        return self::widget($key, 'Menu', [
            'menu_id' => $menuId ? (string) $menuId : '',
            'label' => $label,
        ], [
            'menu' => [
                'orientation' => $vertical ? 'vertical' : 'horizontal',
                'itemGap' => $vertical ? 5 : 10,
                'paddingX' => $vertical ? 0 : 10,
                'paddingY' => 6,
                'borderRadius' => 8,
                'fontSize' => 14,
                'fontWeight' => $vertical ? '400' : '600',
                'color' => '#0a1e45',
                'hoverColor' => '#007bff',
                'itemBgColor' => 'transparent',
                'hoverBgColor' => 'transparent',
                'activeColor' => '#007bff',
                'dropdownBgColor' => '#ffffff',
                'dropdownBorderColor' => '#dbe7f5',
                'collapseOnMobile' => ! $vertical,
            ],
            'menuAlignment' => self::responsive('left'),
        ]);
    }

    private static function linkItem(string $id, string $type, string $label, string $value): array
    {
        return [
            'id' => $id,
            'typeLabel' => '',
            'label' => $label,
            'linkType' => $type,
            'value' => $value,
            'visualType' => 'icon',
            'image' => '',
            'iconName' => '',
            'openInNewTab' => false,
            'nofollow' => false,
            'download' => false,
            'ariaLabel' => $label,
            'title' => '',
        ];
    }

    private static function typography(
        string $color,
        int $size,
        int $weight,
        float $lineHeight,
        string $alignment = 'left'
    ): array {
        return [
            'textControl' => ['color' => $color],
            'fontStyle' => [
                'fontSize' => $size,
                'fontWeight' => $weight,
                'lineHeight' => $lineHeight,
            ],
            'alignment' => self::responsive($alignment),
        ];
    }

    private static function widget(string $key, string $type, array $content, array $settings): array
    {
        return [
            'id' => "layout-template-widget-{$key}",
            'type' => $type,
            'source' => 'core',
            'moduleKey' => 'core',
            'content' => $content,
            'settings' => $settings,
            'isActive' => true,
        ];
    }

    private static function responsive(mixed $desktop, mixed $tablet = null, mixed $mobile = null): array
    {
        return [
            'desktop' => $desktop,
            'tablet' => $tablet ?? $desktop,
            'mobile' => $mobile ?? $tablet ?? $desktop,
        ];
    }

    private static function spacing(int $top, int $right, int $bottom, int $left): array
    {
        $desktop = ['top' => "{$top}px", 'right' => "{$right}px", 'bottom' => "{$bottom}px", 'left' => "{$left}px"];

        return [
            'desktop' => $desktop,
            'tablet' => $desktop,
            'mobile' => [
                'top' => "{$top}px",
                'right' => min($right, 16).'px',
                'bottom' => "{$bottom}px",
                'left' => min($left, 16).'px',
            ],
        ];
    }
}
