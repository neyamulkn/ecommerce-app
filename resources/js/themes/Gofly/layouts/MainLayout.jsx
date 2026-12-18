import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import '../assets/styles/theme.css';
import LoadingSkeleton from '@frontend/components/LoadingSkeleton';
import useHeaderScrollState from '@frontend/hooks/useHeaderScrollState';

import Icon from '../components/Icon';
import { useReveal } from '../hooks/effects';
import Footer from './partials/Footer';
import Header from './partials/Header';

function ScrollToTopButton() {
    const visible = useHeaderScrollState(480);

    if (!visible) return null;

    return (
        <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll to top"
            className="fixed bottom-6 right-6 z-40 grid h-11 w-11 place-items-center rounded-full bg-[#0B1220] text-white shadow-[0_16px_35px_-16px_rgba(11,18,32,0.6)] transition hover:bg-[#4F46E5]"
        >
            <Icon name="ArrowUp" size={18} />
        </button>
    );
}

export default function MainLayout() {
    const { pathname } = useLocation();

    useReveal(pathname);

    return (
        <div
            className="gf-body gf-js-reveal flex min-h-screen flex-col font-sans antialiased"
            style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
        >
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
            <link
                href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"
                rel="stylesheet"
            />
            <Header />
            <main className="min-h-[65svh] flex-1">
                <Suspense fallback={<LoadingSkeleton page />}><Outlet /></Suspense>
            </main>
            <Footer />
            <ScrollToTopButton />
        </div>
    );
}
