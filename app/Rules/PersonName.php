<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/** A person's name in any script: letters and marks with spaces, dots, apostrophes and hyphens (O'Neil, Anne-Marie). */
class PersonName implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || $value === '') {
            return;
        }

        if (! is_string($value) || ! preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s.'’-]{0,149}$/u", trim($value))) {
            $fail('The :attribute may only contain letters, spaces, dots, apostrophes and hyphens.');
        }
    }
}
