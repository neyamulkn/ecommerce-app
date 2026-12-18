import useSellerCan from "./useSellerCan";

export default function SellerPermissionRoute({ permission, children }) {
    const can = useSellerCan();
    const allowed = Array.isArray(permission)
        ? permission.some((key) => can(key))
        : can(permission);

    if (allowed) return children;

    return (
        <section className="flex min-h-[60vh] items-center justify-center px-4">
            <div className="max-w-md text-center">
                <p className="text-sm font-semibold uppercase tracking-wide text-red-600">403</p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-950">Access denied</h1>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                    You do not have permission to open this seller page.
                </p>
                <a href="/seller" className="mt-6 inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white">
                    Back to dashboard
                </a>
            </div>
        </section>
    );
}
