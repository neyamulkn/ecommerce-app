import { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { loadFrontendPackages } from '@/package-loader/loadFrontendPackages';

import AppLoadingScreen from '@frontend/components/AppLoadingScreen';

import '../assets/styles/app.css';

async function bootstrapBuilderPreview() {
    await loadFrontendPackages();
    const { default: BuilderPreviewApp } = await import('./BuilderPreviewApp');

    ReactDOM.createRoot(document.getElementById('builder-preview-root')).render(
        <BrowserRouter>
            <Suspense fallback={<AppLoadingScreen />}>
                <BuilderPreviewApp />
            </Suspense>
        </BrowserRouter>,
    );
}

bootstrapBuilderPreview();
