<?php

namespace Modules\Conversations\Channels;

use Illuminate\Contracts\Container\Container;
use Modules\Conversations\Contracts\ChannelDriver;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use RuntimeException;

/**
 * Resolves the driver that speaks a given channel.
 *
 * Adding a channel is a two-line change here plus the driver itself.
 */
class ChannelManager
{
    private const DRIVERS = [
        Channel::WhatsApp->value => WhatsAppDriver::class,
        Channel::Messenger->value => MessengerDriver::class,
        Channel::Instagram->value => InstagramDriver::class,
    ];

    /** @var array<string, ChannelDriver> */
    private array $resolved = [];

    public function __construct(private readonly Container $container)
    {
    }

    public function driver(Channel|string $channel): ChannelDriver
    {
        $key = $channel instanceof Channel ? $channel->value : $channel;

        if (! isset(self::DRIVERS[$key])) {
            throw new RuntimeException("Unsupported conversation channel [{$key}].");
        }

        return $this->resolved[$key] ??= $this->container->make(self::DRIVERS[$key]);
    }

    public function forAccount(ChannelAccount $account): ChannelDriver
    {
        $channel = $account->channel ?? Channel::WhatsApp->value;

        if ($account->provider === SampleDriver::PROVIDER) {
            return $this->resolved[SampleDriver::PROVIDER.':'.$channel] ??= new SampleDriver(Channel::from($channel));
        }

        return $this->driver($channel);
    }

    public function supports(?string $channel): bool
    {
        return $channel !== null && isset(self::DRIVERS[$channel]);
    }
}
