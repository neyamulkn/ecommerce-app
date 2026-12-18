import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";

import { useEffect } from "react";

import { useAuthModal } from "../lib/authModal";

export default function AuthShell({ eyebrow, title, description, children }) {
    // Inside the sign-in dialog the dialog is the frame; only the heading and the form are drawn.
    const modal = useAuthModal();

    // The dialog opens once the form is on screen.
    useEffect(() => {
        modal?.markReady?.();
    }, [modal]);

    if (modal) {
        return (
            <div className="auth-modal__content my-auto w-full">
                <div className="pr-10 md:pr-0">
                    <p className="text-sm font-semibold text-blue-600">{eyebrow}</p>
                    <h2 id="auth-modal-title" className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-[28px] sm:leading-tight">
                        {title}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
                </div>
                <div className="mt-7">{children}</div>
                <p className="mt-6 text-center text-xs leading-5 text-slate-400">
                    By continuing, you agree to keep your account credentials secure.
                </p>
            </div>
        );
    }

    const siteName =
        globalThis.__FRONTEND_SETTINGS__?.site_settings?.site_name || "Customer Portal";

    return (
        <main className="min-h-[calc(100vh-4rem)] bg-slate-950">
        {/* <main className="min-h-[calc(100vh-4rem)] bg-slate-950 lg:grid lg:grid-cols-[minmax(360px,0.85fr)_minmax(520px,1.15fr)]"> */}
            {/* <section className="relative hidden overflow-hidden px-12 py-14 text-white lg:flex lg:flex-col">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,.35),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(14,165,233,.2),transparent_45%)]" />
                <a
                    href="/"
                    className="relative z-10 inline-flex items-center gap-3 text-lg font-bold"
                >
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500 shadow-lg shadow-blue-500/30">
                        <Sparkles size={20} />
                    </span>
                    {siteName}
                </a>

                <div className="relative z-10 my-auto max-w-lg py-16">
                    <p className="mb-4 text-sm font-semibold uppercase tracking-[0.24em] text-blue-300">
                        Your account
                    </p>
                    <h2 className="text-4xl font-bold leading-tight">
                        Everything you need, in one secure place.
                    </h2>
                    <div className="mt-9 space-y-5 text-slate-300">
                        {[
                            "Review purchases and follow order progress",
                            "Keep your contact and delivery details current",
                            "Manage account security without contacting support",
                        ].map((item) => (
                            <div key={item} className="flex items-center gap-3">
                                <CheckCircle2 className="text-blue-400" size={20} />
                                <span>{item}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="relative z-10 flex items-center gap-2 text-sm text-slate-400">
                    <ShieldCheck size={17} /> Secure customer access
                </div>
            </section> */}

            <section className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-slate-50 px-5 py-10 sm:px-8">
                <div className="w-full max-w-md">
                    <a
                        href="/"
                        className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600 lg:hidden"
                    >
                        <ArrowLeft size={17} /> Back to website
                    </a>
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-9">
                        <p className="text-sm font-semibold text-blue-600">{eyebrow}</p>
                        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                            {title}
                        </h1>
                        <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
                        <div className="mt-8">{children}</div>
                    </div>
                    <p className="mt-6 text-center text-xs leading-5 text-slate-400">
                        By continuing, you agree to keep your account credentials secure.
                    </p>
                </div>
            </section>
        </main>
    );
}
