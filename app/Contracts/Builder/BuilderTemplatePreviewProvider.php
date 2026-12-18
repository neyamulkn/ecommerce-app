<?php

namespace App\Contracts\Builder;

use App\Models\BuilderTemplate;
use Illuminate\Http\Request;

interface BuilderTemplatePreviewProvider
{
    public function supports(BuilderTemplate $template): bool;

    /**
     * @return array{
     *     entity: array<string, mixed>,
     *     options: array<int, array{id: int, label: string}>,
     *     selected_id: int|null,
     *     is_demo: bool
     * }
     */
    public function resolve(BuilderTemplate $template, Request $request): array;
}
