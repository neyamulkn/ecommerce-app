import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import LoadingSkeleton from '@frontend/components/LoadingSkeleton';
import MobileTabBar from '@frontend/components/storefront/MobileTabBar';
import Footer from '@frontend/layouts/partials/Footer';
import Header from '@frontend/layouts/partials/Header';
import { resolveActiveThemeLayout } from '@frontend/theme/themeLayoutRegistry';
import { isAccountPage } from '@frontend/utils/accountPages';

export default function MainLayout() {
    const ThemeLayout = resolveActiveThemeLayout('MainLayout');
    const { pathname } = useLocation();

    if (ThemeLayout) return <ThemeLayout />;

    return (
        // Phones and tablets get the app tab bar, so the page keeps room for it at the bottom.
        <div className="root flex min-h-screen flex-col overflow-x-clip pb-[calc(4rem+env(safe-area-inset-bottom))] antialiased lg:pb-0">
            <Header />
            <main className="min-h-[65svh] flex-1">
                <Suspense fallback={<LoadingSkeleton page />}><Outlet /></Suspense>
            </main>
            {isAccountPage(pathname) ? null : <Footer />}
            <MobileTabBar />
        </div>
    );
}
