<?php

namespace Modules\Conversations\Channels\Data;

/**
 * Media fetched from a channel, ready to be written to local storage.
 */
class DownloadedMedia
{
    public function __construct(
        public readonly string $contents,
        public readonly string $fileName,
        public readonly ?string $mimeType,
        public readonly ?string $externalMediaId = null,
        public readonly ?string $caption = null,
    ) {
    }
}
