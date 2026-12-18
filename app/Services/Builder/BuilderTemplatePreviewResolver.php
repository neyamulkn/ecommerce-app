<?php

namespace App\Services\Builder;

use App\Contracts\Builder\BuilderTemplatePreviewProvider;
use App\Models\BuilderTemplate;
use Illuminate\Contracts\Container\Container;
use Illuminate\Http\Request;

final class BuilderTemplatePreviewResolver
{
    public function __construct(private readonly Container $container) {}

    /**
     * @return array<string, mixed>|null
     */
    public function resolve(BuilderTemplate $template, Request $request): ?array
    {
        foreach ($this->container->tagged('builder.template-preview') as $provider) {
            if (
                $provider instanceof BuilderTemplatePreviewProvider
                && $provider->supports($template)
            ) {
                return $provider->resolve($template, $request);
            }
        }

        return null;
    }
}
