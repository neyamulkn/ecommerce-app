<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\CustomerPortal\CustomerAccountService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class CustomerEmailVerificationController extends Controller
{
    public function __invoke(Request $request, int $id, string $hash, CustomerAccountService $accounts): RedirectResponse
    {
        abort_unless($request->hasValidSignature(), 403, 'This verification link is invalid or expired.');

        $user = User::query()
            ->whereKey($id)
            ->where('user_type', 'customer')
            ->firstOrFail();

        abort_unless(
            hash_equals($hash, sha1($user->getEmailForVerification())),
            403,
            'This verification link is invalid.',
        );

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
            // Their guest orders come with them now that the email is proven theirs.
            $accounts->claimGuestCustomer($user);
        }

        $query = ['email_verified' => 1];

        if ($user->status === 'pending') {
            $query['approval_pending'] = 1;
        } elseif ($user->status !== 'active') {
            $query['account_inactive'] = 1;
        }

        return redirect('/login?'.http_build_query($query));
    }
}
