import { useEffect, useMemo, useState } from 'react';
import { Route, Routes } from 'react-router-dom';

import { recolorForPreview } from '@/shared/brandColors';
import {
    BUILDER_PREVIEW_READY,
    BUILDER_PREVIEW_SECTION_SELECTED,
    BUILDER_PREVIEW_UPDATE,
    isTrustedBuilderPreviewMessage,
} from '@/shared/builderPreviewProtocol';

import PageSectionsRenderer from '@frontend/components/builder/PageSectionsRenderer';
import { FrontendSettingsProvider } from '@frontend/context/FrontendSettingsContext';
import { LocaleProvider, useLocale } from '@frontend/context/LocaleContext';
import MainLayout from '@frontend/layouts/MainLayout';


const initialPayload = {
    sections: [],
    entity: null,
    page: null,
    locale: null,
    deviceType: 'desktop',
};

function PreviewPage() {
    const [payload, setPayload] = useState(initialPayload);
    const { setLocale } = useLocale();
    const contextData = useMemo(() => ({
        entity: payload.entity,
        page: payload.page,
    }), [payload.entity, payload.page]);

    useEffect(() => {
        const handleMessage = (event) => {
            if (!isTrustedBuilderPreviewMessage(event, window.parent)) return;
            if (event.data?.type !== BUILDER_PREVIEW_UPDATE) return;

            setPayload((current) => ({
                ...current,
                ...(event.data.payload || {}),
                sections: Array.isArray(event.data.payload?.sections)
                    ? recolorForPreview(event.data.payload.sections)
                    : current.sections,
            }));
        };

        window.addEventListener('message', handleMessage);
        window.parent.postMessage({ type: BUILDER_PREVIEW_READY }, window.location.origin);

        return () => window.removeEventListener('message', handleMessage);
    }, []);

    useEffect(() => {
        if (payload.page?.name) {
            document.title = `Preview: ${payload.page.name}`;
        }
    }, [payload.page]);

    useEffect(() => {
        if (payload.locale) setLocale(payload.locale);
    }, [payload.locale, setLocale]);

    useEffect(() => {
        const preventNavigation = (event) => {
            const link = event.target.closest('a');
            if (link) event.preventDefault();
        };
        const preventSubmit = (event) => event.preventDefault();

        document.addEventListener('click', preventNavigation);
        document.addEventListener('submit', preventSubmit);

        return () => {
            document.removeEventListener('click', preventNavigation);
            document.removeEventListener('submit', preventSubmit);
        };
    }, []);

    const selectSection = (sectionId) => {
        window.parent.postMessage({
            type: BUILDER_PREVIEW_SECTION_SELECTED,
            payload: { sectionId },
        }, window.location.origin);
    };

    return (
        <PageSectionsRenderer
            sections={payload.sections}
            deviceType={payload.deviceType}
            onSectionSelect={selectSection}
            contextData={contextData}
        />
    );
}

export default function BuilderPreviewApp() {
    return (
        <FrontendSettingsProvider>
            <LocaleProvider>
                <Routes>
                    <Route element={<MainLayout />}>
                        <Route path="*" element={<PreviewPage />} />
                    </Route>
                </Routes>
            </LocaleProvider>
        </FrontendSettingsProvider>
    );
}
