<?php

namespace App\Models\Scopes;

use App\Services\Theme\ActiveTheme;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

class ActiveThemeScope implements Scope
{
    public function apply(Builder $builder, Model $model): void
    {
        $builder->where($model->qualifyColumn('theme'), ActiveTheme::key());
    }
}
