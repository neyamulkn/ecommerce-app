import { PackageCheck } from "lucide-react";
import { Link } from "react-router-dom";

export function ProductDetailsLoading() {
    return (
        <main className="min-h-screen animate-pulse bg-slate-50 pb-20 pt-4 sm:pt-8">
            <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:px-8">
                <div className="aspect-square rounded-3xl bg-slate-200" />
                <div className="space-y-5 py-4">
                    <div className="h-4 w-32 rounded bg-slate-200" />
                    <div className="h-12 w-4/5 rounded bg-slate-200" />
                    <div className="h-8 w-40 rounded bg-slate-200" />
                    <div className="h-20 rounded bg-slate-100" />
                    <div className="h-28 rounded-2xl bg-slate-100" />
                </div>
            </div>
        </main>
    );
}

export function ProductDetailsError({ notFound }) {
    return (
        <main className="grid min-h-[70svh] place-items-center bg-slate-50 px-4 py-16 text-center">
            <div>
                <PackageCheck className="mx-auto text-slate-300" size={52} />
                <h1 className="mt-5 text-3xl font-black text-slate-900">
                    {notFound ? "Product not found" : "Unable to load this product"}
                </h1>
                <p className="mt-2 text-slate-500">
                    {notFound
                        ? "It may be unavailable or no longer published."
                        : "Please try again in a moment."}
                </p>
                <Link
                    to="/products"
                    className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"
                >
                    Browse products
                </Link>
            </div>
        </main>
    );
}
