import { lazy, Suspense, useEffect, useState } from "react";
import {
    Link,
    Navigate,
    Route,
    Routes,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router-dom";

import { sellerApi } from "./sellerApi";
import { SellerAuthProvider } from "./SellerAuthContext";
import SellerComingSoon from "./SellerComingSoon";
import { sellerPlaceholderRoutes } from "./sellerNavigation";
import { getSellerPortalRoutes } from "./sellerPackageRegistry";
import SellerPermissionRoute from "./SellerPermissionRoute";

const SellerProductList = lazy(() =>
    import("./SellerProducts").then((module) => ({ default: module.SellerProductList }))
);
const SellerProductForm = lazy(() => import("./SellerSharedProductForm"));
const SellerBundleWorkspace = lazy(() => import("./SellerBundleWorkspace"));
const SellerLayout = lazy(() => import("./SellerLayout"));
const SellerOrders = lazy(() => import("./SellerOrders"));
const SellerReturns = lazy(() => import("./SellerReturns"));
const SellerFinance = lazy(() => import("./SellerFinance"));
const SellerSettings = lazy(() => import("./SellerSettings"));
const SellerStaff = lazy(() =>
    import("./SellerTeamAdminUI").then((module) => ({ default: module.SellerStaff }))
);
const SellerRoles = lazy(() =>
    import("./SellerTeamAdminUI").then((module) => ({ default: module.SellerRoles }))
);

const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const messageFrom = (error) =>
    Object.values(error.response?.data?.errors || {})
        .flat()
        .find(Boolean) ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

function AuthLayout({ title, description, children }) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
            <div className="w-full max-w-md">
                <Link to="/" className="mb-6 block text-sm font-semibold text-blue-700">
                    ← Back to website
                </Link>
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
                    <p className="text-sm font-semibold text-blue-700">Seller portal</p>
                    <h1 className="mt-2 text-2xl font-bold text-slate-950">{title}</h1>
                    <p className="mt-2 text-sm text-slate-500">{description}</p>
                    <div className="mt-7">{children}</div>
                </section>
            </div>
        </main>
    );
}

function Field({ label, name, type = "text", value, onChange, autoComplete }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label} <span className="text-red-600">*</span>
            <input
                className={inputClass}
                name={name}
                type={type}
                value={value}
                onChange={onChange}
                autoComplete={autoComplete}
                required
            />
        </label>
    );
}

function Login({ onLogin, registrationEnabled, emailVerificationRequired }) {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [form, setForm] = useState({ email: "", password: "", remember: false });
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [needsVerification, setNeedsVerification] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setError("");
        setNeedsVerification(false);
        setBusy(true);
        try {
            const { data } = await sellerApi.login(form);
            onLogin(data.data);
            navigate("/seller", { replace: true });
        } catch (requestError) {
            setError(messageFrom(requestError));
            setNeedsVerification(Boolean(requestError.response?.data?.errors?.verification));
        } finally {
            setBusy(false);
        }
    };

    const resend = async () => {
        if (!form.email) {
            setError("Enter your email address first.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            const { data } = await sellerApi.resendVerification(form.email);
            setNotice(data.message);
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthLayout title="Sign in" description="Manage your shop from one place.">
            {searchParams.has("email_verified") ? (
                <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                    Email verified. Sign in after your shop is approved.
                </p>
            ) : null}
            {searchParams.has("password_reset") ? (
                <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                    Password updated. You can sign in now.
                </p>
            ) : null}
            {notice ? (
                <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-700">{notice}</p>
            ) : null}
            {error ? (
                <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </p>
            ) : null}
            <form onSubmit={submit} className="space-y-4">
                <Field
                    label="Email address"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(event) => {
                        setForm((current) => ({ ...current, email: event.target.value }));
                        setNeedsVerification(false);
                    }}
                />
                <Field
                    label="Password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={form.password}
                    onChange={(event) =>
                        setForm((current) => ({ ...current, password: event.target.value }))
                    }
                />
                <div className="flex items-center justify-between gap-3 text-sm">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-slate-600">
                        <input
                            type="checkbox"
                            checked={form.remember}
                            onChange={(event) =>
                                setForm((current) => ({
                                    ...current,
                                    remember: event.target.checked,
                                }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        Remember me
                    </label>
                    <Link
                        className="font-semibold text-blue-700 hover:underline"
                        to="/seller/forgot-password"
                    >
                        Forgot password?
                    </Link>
                </div>
                <button
                    disabled={busy}
                    className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                    {busy ? "Please wait..." : "Sign in"}
                </button>
            </form>
            {emailVerificationRequired && needsVerification ? (
                <button
                    type="button"
                    disabled={busy}
                    onClick={resend}
                    className="mt-4 text-sm font-medium text-blue-700 hover:underline"
                >
                    Resend verification email
                </button>
            ) : null}
            {registrationEnabled ? (
                <p className="mt-5 text-sm text-slate-600">
                    New seller?{" "}
                    <Link className="font-semibold text-blue-700" to="/seller/register">
                        Create an account
                    </Link>
                </p>
            ) : null}
        </AuthLayout>
    );
}

function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
            const { data } = await sellerApi.forgotPassword(email);
            setMessage(data.message);
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthLayout
            title="Forgot your password?"
            description="Enter your seller account email and we will send a secure reset link."
        >
            {message ? (
                <p className="rounded-lg bg-green-50 p-4 text-sm text-green-800">{message}</p>
            ) : (
                <form onSubmit={submit} className="space-y-4">
                    {error ? (
                        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </p>
                    ) : null}
                    <Field
                        label="Email address"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                    <button
                        disabled={busy}
                        className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                        {busy ? "Sending..." : "Send reset link"}
                    </button>
                </form>
            )}
            <Link
                className="mt-5 inline-block text-sm font-semibold text-blue-700"
                to="/seller/login"
            >
                Back to sign in
            </Link>
        </AuthLayout>
    );
}

function ResetPassword() {
    const { token } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [form, setForm] = useState({
        email: searchParams.get("email") || "",
        password: "",
        password_confirmation: "",
    });
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
            await sellerApi.resetPassword({ token, ...form });
            navigate("/seller/login?password_reset=1", { replace: true });
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setBusy(false);
        }
    };

    const change = (event) =>
        setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

    return (
        <AuthLayout
            title="Create a new password"
            description="Choose a new password for your seller account."
        >
            <form onSubmit={submit} className="space-y-4">
                {error ? (
                    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {error}
                    </p>
                ) : null}
                <Field
                    label="Email address"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={change}
                />
                <Field
                    label="New password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={change}
                />
                <Field
                    label="Confirm new password"
                    name="password_confirmation"
                    type="password"
                    autoComplete="new-password"
                    value={form.password_confirmation}
                    onChange={change}
                />
                <button
                    disabled={busy}
                    className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                    {busy ? "Updating..." : "Reset password"}
                </button>
            </form>
            <Link
                className="mt-5 inline-block text-sm font-semibold text-blue-700"
                to="/seller/login"
            >
                Back to sign in
            </Link>
        </AuthLayout>
    );
}

function Register({ settings }) {
    const [form, setForm] = useState({
        name: "",
        shop_name: "",
        email: "",
        password: "",
        password_confirmation: "",
        terms: false,
    });
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);

    if (!settings.registration_enabled) {
        return (
            <AuthLayout
                title="Registration is closed"
                description="New seller applications are not being accepted right now."
            >
                <Link className="text-sm font-semibold text-blue-700" to="/seller/login">
                    Back to sign in
                </Link>
            </AuthLayout>
        );
    }

    const submit = async (event) => {
        event.preventDefault();
        setError("");
        setBusy(true);
        try {
            const { data } = await sellerApi.register(form);
            setSuccess(data.message);
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setBusy(false);
        }
    };

    const change = (event) =>
        setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

    return (
        <AuthLayout
            title="Create a seller account"
            description="Tell us who you are and the name of your shop."
        >
            {success ? (
                <div className="rounded-xl bg-green-50 p-4 text-sm text-green-800">
                    <p>{success}</p>
                    <Link className="mt-3 inline-block font-semibold underline" to="/seller/login">
                        Go to sign in
                    </Link>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-4">
                    {error ? (
                        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </p>
                    ) : null}
                    <Field
                        label="Your name"
                        name="name"
                        autoComplete="name"
                        value={form.name}
                        onChange={change}
                    />
                    <Field
                        label="Shop name"
                        name="shop_name"
                        value={form.shop_name}
                        onChange={change}
                    />
                    <Field
                        label="Email address"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={change}
                    />
                    <Field
                        label="Password"
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        onChange={change}
                    />
                    <Field
                        label="Confirm password"
                        name="password_confirmation"
                        type="password"
                        autoComplete="new-password"
                        value={form.password_confirmation}
                        onChange={change}
                    />
                    <label className="flex items-start gap-2 text-sm text-slate-600">
                        <input
                            type="checkbox"
                            checked={form.terms}
                            onChange={(event) =>
                                setForm((current) => ({ ...current, terms: event.target.checked }))
                            }
                            required
                        />
                        I agree to the seller terms and account rules.
                    </label>
                    <button
                        disabled={busy}
                        className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                        {busy ? "Creating..." : "Create account"}
                    </button>
                </form>
            )}
            {!success ? (
                <p className="mt-5 text-sm text-slate-600">
                    Already registered?{" "}
                    <Link className="font-semibold text-blue-700" to="/seller/login">
                        Sign in
                    </Link>
                </p>
            ) : null}
        </AuthLayout>
    );
}

function Dashboard({ seller, onLogout, children }) {
    return (
        <Suspense
            fallback={
                <div className="grid min-h-screen place-items-center">Loading workspace...</div>
            }
        >
            <SellerLayout seller={seller} onLogout={onLogout}>
                {children || (
                    <div>
                        <h1 className="text-2xl font-bold text-slate-950">
                            Welcome, {seller.user.name}
                        </h1>
                        <p className="mt-2 text-slate-600">
                            Manage your product drafts and review their publishing status.
                        </p>
                        <Link
                            to="/seller/products"
                            className="mt-5 inline-block rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
                        >
                            Manage products
                        </Link>
                    </div>
                )}
            </SellerLayout>
        </Suspense>
    );
}

export default function SellerPortal() {
    const packageRoutes = getSellerPortalRoutes();
    const [settings, setSettings] = useState(null);
    const [seller, setSeller] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        Promise.all([sellerApi.settings(), sellerApi.me().catch(() => null)])
            .then(([settingsResponse, accountResponse]) => {
                setSettings(settingsResponse.data.data);
                setSeller(accountResponse?.data?.data || null);
            })
            .catch(() => setLoadError("Seller portal is unavailable. Please try again later."))
            .finally(() => setLoading(false));
    }, []);

    const logout = async () => {
        try {
            await sellerApi.logout();
            setSeller(null);
            window.location.assign("/seller/login");
        } catch {
            setLoadError("Could not sign out. Please try again.");
        }
    };

    if (loading)
        return (
            <div className="grid min-h-screen place-items-center text-slate-500">
                Loading seller portal...
            </div>
        );
    if (loadError)
        return (
            <div role="alert" className="p-8 text-center text-red-700">
                {loadError}
            </div>
        );

    return (
        <SellerAuthProvider seller={seller}>
            <Routes>
                <Route
                    path="/seller/login"
                    element={
                        seller ? (
                            <Navigate to="/seller" replace />
                        ) : (
                            <Login
                                onLogin={setSeller}
                                registrationEnabled={settings.registration_enabled}
                                emailVerificationRequired={settings.require_email_verification}
                            />
                        )
                    }
                />
                <Route
                    path="/seller/register"
                    element={
                        seller ? (
                            <Navigate to="/seller" replace />
                        ) : (
                            <Register settings={settings} />
                        )
                    }
                />
                <Route
                    path="/seller/forgot-password"
                    element={seller ? <Navigate to="/seller" replace /> : <ForgotPassword />}
                />
                <Route path="/seller/reset-password/:token" element={<ResetPassword />} />
                <Route
                    path="/seller"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-dashboard-view">
                                <Dashboard seller={seller} onLogout={logout} />
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                {[{ path: "/seller/bundles", edit: false }, { path: "/seller/bundles/create", edit: true }, { path: "/seller/bundles/:id/edit", edit: true }].map(({ path, edit }) => (
                    <Route key={path} path={path} element={seller ? (
                        <SellerPermissionRoute permission={edit ? "seller-products-manage" : "seller-bundles-view"}>
                            <Dashboard seller={seller} onLogout={logout}>
                                <Suspense fallback={<p>Loading bundles...</p>}><SellerBundleWorkspace edit={edit} /></Suspense>
                            </Dashboard>
                        </SellerPermissionRoute>
                    ) : <Navigate to="/seller/login" replace />} />
                ))}
                <Route
                    path="/seller/products"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-products-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading products...</p>}>
                                        <SellerProductList />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/products/new"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-products-manage">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading form...</p>}>
                                        <SellerProductForm />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/products/:id/edit"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-products-manage">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading form...</p>}>
                                        <SellerProductForm />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/orders"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-orders-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading orders...</p>}>
                                        <SellerOrders />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/returns"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-returns-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading returns...</p>}>
                                        <SellerReturns />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/finance"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-finance-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading finance...</p>}>
                                        <SellerFinance />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/staff"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-staff-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading staff...</p>}>
                                        <SellerStaff />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/roles"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-roles-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading roles...</p>}>
                                        <SellerRoles />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                <Route
                    path="/seller/settings"
                    element={
                        seller ? (
                            <SellerPermissionRoute permission="seller-settings-view">
                                <Dashboard seller={seller} onLogout={logout}>
                                    <Suspense fallback={<p>Loading settings...</p>}>
                                        <SellerSettings onUpdated={setSeller} />
                                    </Suspense>
                                </Dashboard>
                            </SellerPermissionRoute>
                        ) : (
                            <Navigate to="/seller/login" replace />
                        )
                    }
                />
                {sellerPlaceholderRoutes.map((route) => (
                    <Route
                        key={route.path}
                        path={route.path}
                        element={
                            seller ? (
                                <SellerPermissionRoute permission={route.permission}>
                                    <Dashboard seller={seller} onLogout={logout}>
                                        <SellerComingSoon {...route} />
                                    </Dashboard>
                                </SellerPermissionRoute>
                            ) : (
                                <Navigate to="/seller/login" replace />
                            )
                        }
                    />
                ))}
                {packageRoutes.map((route) => (
                    <Route
                        key={route.id}
                        path={route.path}
                        element={
                            seller ? (
                                <SellerPermissionRoute permission={route.permission}>
                                    <Dashboard seller={seller} onLogout={logout}>
                                        <Suspense fallback={<p>Loading page...</p>}>
                                            {route.element}
                                        </Suspense>
                                    </Dashboard>
                                </SellerPermissionRoute>
                            ) : (
                                <Navigate to="/seller/login" replace />
                            )
                        }
                    />
                ))}
                <Route path="*" element={<Navigate to="/seller" replace />} />
            </Routes>
        </SellerAuthProvider>
    );
}
