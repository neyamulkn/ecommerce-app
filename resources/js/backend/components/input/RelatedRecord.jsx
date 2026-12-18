import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api from "@backend/api/axios";

const optionCache = {};

export default function RelatedRecord({
    className = "",
    emptyText = "No related record",
    linkable = true,
    moduleKey,
    record,
    recordId,
    resourceType,
    showDescription = true,
    showLinkIcon = true,
}) {
    const recordEndpoint = moduleKey && resourceType && recordId
        ? `/module-record/${moduleKey}/${resourceType}/${recordId}`
        : "";
    const initialOption = record || null;
    const [option, setOption] = useState(initialOption);
    const hasRecordReference = Boolean(recordEndpoint);
    const [loading, setLoading] = useState(Boolean(hasRecordReference && !initialOption));

    useEffect(() => {
        let active = true;

        if (record) {
            setOption(record);
            setLoading(false);
            return () => {
                active = false;
            };
        }

        if (!hasRecordReference) {
            setOption(null);
            setLoading(false);
            return () => {
                active = false;
            };
        }

        const cacheKey = recordEndpoint;
        if (optionCache[cacheKey]) {
            setOption(optionCache[cacheKey]);
            setLoading(false);
            return () => {
                active = false;
            };
        }

        setLoading(true);
        api.get(recordEndpoint)
            .then((response) => {
                const record = response.data?.data || null;
                optionCache[cacheKey] = record;
                if (active) setOption(record);
            })
            .catch(() => {
                if (active) setOption(null);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [hasRecordReference, record, recordEndpoint]);

    if (loading) {
        return (
            <span className={`text-sm text-slate-400 ${className}`}>Loading related record...</span>
        );
    }

    if (!option) {
        return <span className={`text-sm text-slate-400 ${className}`}>{emptyText}</span>;
    }

    const content = (
        <span className="min-w-0 flex flex-col truncate">
            <span className="block truncate font-medium text-slate-700">{option.label}</span>
            {showDescription && option.description ? (
                <span className="block truncate text-xs text-slate-500">{option.description}</span>
            ) : null}
        </span>
    );

    if (!linkable || !option.url) {
        return <span className={`block min-w-0 ${className}`}>{content}</span>;
    }

    return (
        <Link
            to={option.url}
            className={`inline-flex min-w-0 items-center gap-1.5 text-left hover:text-blue-600 hover:underline ${className}`}
        >
            {content}
            {showLinkIcon ? <ExternalLink className="size-3.5 shrink-0 text-slate-400" /> : null}
        </Link>
    );
}
