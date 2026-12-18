import { useAuthModal } from "../lib/authModal";

export default function PortalLoading() {
    // Inside the sign-in dialog the wait is shown in the dialog, not as a full screen.
    const inDialog = Boolean(useAuthModal());

    return (
        <div className={inDialog ? "grid min-h-[320px] place-items-center" : "grid min-h-screen place-items-center bg-slate-50"}>
            <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                Loading your account...
            </div>
        </div>
    );
}
