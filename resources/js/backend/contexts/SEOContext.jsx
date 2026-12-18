import { createContext, useContext, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";

import api from "@backend/api/axios"; // your axios instance

const SEOContext = createContext();

export function SEOProvider({ children }) {
    const [defaultSeo, setDefaultSeo] = useState({
        title: "Admin Panel",
        description: "Manage Admin Panel",
        keywords: "",
        og_title: "",
        og_description: "",
        og_image: "",
    });
    const location = useLocation();
    const [pageSeo, setPageSeo] = useState({});

    useEffect(() => {
        // fetch general settings from API
        api.get("/settings/general")
            .then((res) => {
                if (res.data.status) setDefaultSeo(res.data.data);
            })
            .catch((err) => console.error("Failed to load default SEO", err));
    }, []);

    const seo = {
        title: pageSeo.title || defaultSeo.title,
        description: pageSeo.description || defaultSeo.description,
        keywords: pageSeo.keywords || defaultSeo.keywords,
        og_title: pageSeo.og_title || defaultSeo.og_title,
        og_description: pageSeo.og_description || defaultSeo.og_description,
        og_image: pageSeo.og_image || defaultSeo.og_image,
    };

    return (
        <SEOContext.Provider value={{ pageSeo, setPageSeo, defaultSeo }}>
            <Helmet key={location.pathname}>
                <title>{seo.title}</title>
                <meta name="description" content={seo.description} />
                <meta name="keywords" content={seo.keywords} />
                <meta property="og:title" content={seo.og_title} />
                <meta property="og:description" content={seo.og_description} />
                {seo.og_image && <meta property="og:image" content={seo.og_image} />}
            </Helmet>
            {children}
        </SEOContext.Provider>
    );
}

export function useSEO() {
    return useContext(SEOContext);
}
