import { Link } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";

export default function Forbidden() {
    return (
        <>
            <PageTitle>Access Denied</PageTitle>
            <div className="flex min-h-[60vh] items-center justify-center px-4">
                <div className="max-w-md text-center">
                    <p className="text-sm font-semibold uppercase tracking-wide text-red-600">403</p>
                    <h1 className="mt-3 text-2xl font-semibold text-gray-900">Access denied</h1>
                    <p className="mt-3 text-sm leading-6 text-gray-600">
                        You do not have permission to open this admin page.
                    </p>
                    <Link
                        to="/admin"
                        className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800"
                    >
                        Back to dashboard
                    </Link>
                </div>
            </div>
        </>
    );
}
