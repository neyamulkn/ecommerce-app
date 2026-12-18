<?php

namespace Addons\DocumentIntelligence\Services\Parsers;

interface ParserInterface
{
    public function parse(string $rawText): array;
}
