<?php

namespace Modules\Conversations\Channels\Data;

/**
 * The entry points a business configures on a Messenger or Instagram account:
 * what a first-time visitor sees before they have typed anything.
 *
 * Meta calls this the "messenger profile". It is set once per account and is
 * independent of any conversation.
 */
class ChannelProfileConfig
{
    /**
     * @param  string|null  $greeting  Shown above the Get Started button.
     * @param  array<int, array{question: string, payload?: string}>  $iceBreakers  Tappable starter questions.
     * @param  array<int, array{title: string, url?: string, payload?: string}>  $persistentMenu  Always-visible menu.
     */
    public function __construct(
        public readonly ?string $greeting = null,
        public readonly array $iceBreakers = [],
        public readonly array $persistentMenu = [],
        public readonly ?string $getStartedPayload = 'GET_STARTED',
    ) {
    }

    public static function fromArray(?array $config): self
    {
        $config ??= [];

        return new self(
            greeting: $config['greeting'] ?? null,
            iceBreakers: array_values(array_filter(
                (array) ($config['ice_breakers'] ?? []),
                fn ($item): bool => filled($item['question'] ?? null)
            )),
            persistentMenu: array_values(array_filter(
                (array) ($config['persistent_menu'] ?? []),
                fn ($item): bool => filled($item['title'] ?? null)
            )),
            getStartedPayload: $config['get_started_payload'] ?? 'GET_STARTED',
        );
    }

    public function toArray(): array
    {
        return [
            'greeting' => $this->greeting,
            'ice_breakers' => $this->iceBreakers,
            'persistent_menu' => $this->persistentMenu,
            'get_started_payload' => $this->getStartedPayload,
        ];
    }

    public function isEmpty(): bool
    {
        return blank($this->greeting) && $this->iceBreakers === [] && $this->persistentMenu === [];
    }
}
