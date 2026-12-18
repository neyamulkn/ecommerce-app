import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import LoadingSkeleton from '@frontend/components/LoadingSkeleton';
import Footer from '@frontend/layouts/partials/Footer';
import Header from '@frontend/layouts/partials/Header';
import { resolveActiveThemeLayout } from '@frontend/theme/themeLayoutRegistry';
import { isAccountPage } from '@frontend/utils/accountPages';

export default function MainLayout() {
    const ThemeLayout = resolveActiveThemeLayout('MainLayout');
    const { pathname } = useLocation();

    if (ThemeLayout) return <ThemeLayout />;

    return (
        <div className="root flex min-h-screen flex-col antialiased">
            <Header />
            <main className="min-h-[65svh] flex-1">
                <Suspense fallback={<LoadingSkeleton page />}><Outlet /></Suspense>
            </main>
            {isAccountPage(pathname) ? null : <Footer />}
        </div>
    );
}
