<?php

namespace Modules\Ecommerce\Exceptions;

use Illuminate\Validation\ValidationException;

/** The courier refused the shop's account or keys, so the next parcel would fail too. */
class CourierAccountRefused extends ValidationException {}
