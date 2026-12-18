import { LoaderCircle } from "lucide-react";
import { useMemo } from "react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";

import { getRuntimeDetailsBuilder } from "@/package-loader/packageRegistry";

import PageBuilder from "@backend/builder/PageBuilder";
import detailsTemplateService from "@backend/services/detailsTemplateService";
import { toastNotify } from "@backend/utils/toast";

export default function DetailsTemplateBuilder() {
    const { context, source = "" } = useParams();
    const navigate = useNavigate();
    const [template, setTemplate] = useState();
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const detailsBuilder = useMemo(
        () => getRuntimeDetailsBuilder(context),
        [context]
    );
    const selectedSource = source;
    const isFixedHeader = context === 'site-header';
    const isLayoutTemplate = context === 'site-footer';
    const packageBuilderUnavailable = Boolean(selectedSource) && !detailsBuilder;

    const selectableTemplates = useMemo(() => templates.filter((item) => (
        isLayoutTemplate
            ? item.context === 'site-header' || item.context === 'site-footer'
            : item.context !== 'site-header' && item.context !== 'site-footer'
    )), [isLayoutTemplate, templates]);

    const sourceSelector = useMemo(() => ({
        label: isLayoutTemplate ? "Site Layout" : "Template",
        value: context,
        title: isLayoutTemplate ? "Choose site layout" : "Choose details template",
        options: selectableTemplates.map((item) => ({
            value: item.context,
            label: item.name,
        })),
        onChange: (nextContext) => {
            if (!nextContext || nextContext === context) return;
            navigate(`/admin/template-builder/${encodeURIComponent(nextContext)}`);
        },
    }), [context, isLayoutTemplate, navigate, selectableTemplates]);

    useEffect(() => {
        if (isFixedHeader || selectedSource) return undefined;

        const controller = new AbortController();

        detailsTemplateService
            .list({
                per_page: 500,
                kind: isLayoutTemplate ? 'layout' : 'details',
                signal: controller.signal,
            })
            .then((result) => setTemplates(result.items || []))
            .catch((error) => {
                if (error.name === "CanceledError" || error.code === "ERR_CANCELED") return;
                toastNotify.error("Unable to load the details template list.");
            });

        return () => controller.abort();
    }, [isFixedHeader, isLayoutTemplate, selectedSource]);

    useEffect(() => {
        if (isFixedHeader) return undefined;

        const controller = new AbortController();

        if (packageBuilderUnavailable) {
            setTemplate(undefined);
            setLoading(false);

            return () => controller.abort();
        }

        if (selectedSource) {
            setTemplate({ id: null, context });
            setLoading(false);

            return () => controller.abort();
        }

        setLoading(true);
        detailsTemplateService
            .showByContext(context, { signal: controller.signal })
            .then(setTemplate)
            .catch((error) => {
                if (error.name === "CanceledError" || error.code === "ERR_CANCELED") {
                    return;
                }

                toastNotify.error(
                    error.response?.data?.message || "Unable to load details template."
                );
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [context, isFixedHeader, packageBuilderUnavailable, selectedSource]);

    if (isFixedHeader) return <Navigate to="/admin/settings?tab=headerfooter" replace />;

    if (loading) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-[#f2f5fa]">
                <div className="flex items-center gap-3 text-sm font-medium text-cTextLightGray">
                    <LoaderCircle className="animate-spin" size={20} />
                    Loading template builder...
                </div>
            </div>
        );
    }

    if (!template) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-[#f2f5fa]">
                <p className="text-sm font-medium text-rose-600">
                    {packageBuilderUnavailable
                        ? "The package builder is unavailable. Refresh the page and try again."
                        : "Details template could not be loaded."}
                </p>
            </div>
        );
    }

    return (
        <PageBuilder
            key={`${template.id}:${selectedSource || "template"}`}
            builderContext={template.context}
            builderService={selectedSource && detailsBuilder
                ? detailsBuilder.service
                : detailsTemplateService}
            exitPath={selectedSource && detailsBuilder
                ? detailsBuilder.exitPath
                : isLayoutTemplate
                    ? "/admin/settings?tab=headerfooter"
                    : "/admin/details-templates"}
            showPageSelector={false}
            showPreviewSelector={false}
            sourceSelector={selectedSource ? null : sourceSelector}
            sourceId={selectedSource || template.id}
        />
    );
}
