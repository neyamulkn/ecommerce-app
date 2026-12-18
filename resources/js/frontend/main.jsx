import { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { loadFrontendPackages } from '@/package-loader/loadFrontendPackages';

import AppStartupError from '@components/ui/AppStartupError';

import GoogleAnalytics from './analytics/GoogleAnalytics';
import AppLoadingScreen from './components/AppLoadingScreen';
import CustomerAccountMenuHost from './components/CustomerAccountMenuHost';
import SiteToaster from './components/SiteToaster';
import FrontendScrollManager from './components/navigation/FrontendScrollManager';
import { FrontendSettingsProvider } from './context/FrontendSettingsContext';
import { LocaleProvider } from './context/LocaleContext';

const rootElement = document.getElementById('frontend-root');

if (!rootElement) {
    throw new Error('Frontend root element was not found.');
}

async function bootstrapFrontend() {
    const [{ default: FrontRoutes }, { preloadSections }] = await Promise.all([
        import('./FrontRoutes'),
        import('./widgets/sectionImport'),
        loadFrontendPackages(),
    ]);

    // The server-rendered page's sections load behind the startup skeleton, so the page does not show a second one.
    await preloadSections(globalThis.__FRONTEND_PAGE__?.sections);

    ReactDOM.createRoot(rootElement).render(
        <BrowserRouter>
            <FrontendSettingsProvider>
                <GoogleAnalytics />
                <LocaleProvider>
                    <FrontendScrollManager />
                    <Suspense fallback={<AppLoadingScreen header />}>
                        <FrontRoutes />
                    </Suspense>
                    <CustomerAccountMenuHost />
                    <SiteToaster />
                </LocaleProvider>
            </FrontendSettingsProvider>
        </BrowserRouter>
    );
}

bootstrapFrontend().catch((error) => {
    console.error('Unable to start the frontend application.', error);
    ReactDOM.createRoot(rootElement).render(<AppStartupError />);
});
