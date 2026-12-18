import { useEffect } from 'react';

import api from "@backend/api/axios";

const SEO = ({ page, language = 'en', fallbackTitle, fallbackDescription }) => {
  useEffect(() => {
    const fetchAndSetSEO = async () => {
      try {
        const response = await api.get(`/seo/${page}`, {
          params: { language }
        });
        const seoData = response.data;

        // Set document title
        document.title = seoData.title || fallbackTitle || 'Default Title';

        // Remove existing meta tags
        const existingMetas = document.querySelectorAll('meta[name], meta[property]');
        existingMetas.forEach(meta => meta.remove());

        // Set meta description
        if (seoData.description) {
          const metaDesc = document.createElement('meta');
          metaDesc.name = 'description';
          metaDesc.content = seoData.description;
          document.head.appendChild(metaDesc);
        }

        // Set meta keywords
        if (seoData.keywords) {
          const metaKeywords = document.createElement('meta');
          metaKeywords.name = 'keywords';
          metaKeywords.content = seoData.keywords;
          document.head.appendChild(metaKeywords);
        }

        // Set robots
        if (seoData.robots) {
          const metaRobots = document.createElement('meta');
          metaRobots.name = 'robots';
          metaRobots.content = seoData.robots;
          document.head.appendChild(metaRobots);
        }

        // Open Graph tags
        if (seoData.og_title) {
          const ogTitle = document.createElement('meta');
          ogTitle.property = 'og:title';
          ogTitle.content = seoData.og_title;
          document.head.appendChild(ogTitle);
        }

        if (seoData.og_description) {
          const ogDesc = document.createElement('meta');
          ogDesc.property = 'og:description';
          ogDesc.content = seoData.og_description;
          document.head.appendChild(ogDesc);
        }

        if (seoData.og_image) {
          const ogImage = document.createElement('meta');
          ogImage.property = 'og:image';
          ogImage.content = seoData.og_image;
          document.head.appendChild(ogImage);
        }

        // Twitter Card tags
        if (seoData.twitter_title) {
          const twitterTitle = document.createElement('meta');
          twitterTitle.name = 'twitter:title';
          twitterTitle.content = seoData.twitter_title;
          document.head.appendChild(twitterTitle);
        }

        if (seoData.twitter_description) {
          const twitterDesc = document.createElement('meta');
          twitterDesc.name = 'twitter:description';
          twitterDesc.content = seoData.twitter_description;
          document.head.appendChild(twitterDesc);
        }

        if (seoData.twitter_image) {
          const twitterImage = document.createElement('meta');
          twitterImage.name = 'twitter:image';
          twitterImage.content = seoData.twitter_image;
          document.head.appendChild(twitterImage);
        }

        // Canonical URL
        let canonicalLink = document.querySelector('link[rel="canonical"]');
        if (seoData.canonical_url) {
          if (!canonicalLink) {
            canonicalLink = document.createElement('link');
            canonicalLink.rel = 'canonical';
            document.head.appendChild(canonicalLink);
          }
          canonicalLink.href = seoData.canonical_url;
        } else if (canonicalLink) {
          canonicalLink.remove();
        }

        // Structured Data (JSON-LD)
        let structuredScript = document.querySelector('script[type="application/ld+json"]');
        if (seoData.structured_data) {
          if (!structuredScript) {
            structuredScript = document.createElement('script');
            structuredScript.type = 'application/ld+json';
            document.head.appendChild(structuredScript);
          }
          structuredScript.textContent = JSON.stringify(seoData.structured_data);
        } else if (structuredScript) {
          structuredScript.remove();
        }

      } catch (error) {
        console.error('Failed to fetch SEO data:', error);
        // Fallback to basic title
        document.title = fallbackTitle || 'Default Title';
        if (fallbackDescription) {
          const metaDesc = document.createElement('meta');
          metaDesc.name = 'description';
          metaDesc.content = fallbackDescription;
          document.head.appendChild(metaDesc);
        }
      }
    };

    if (page) {
      fetchAndSetSEO();
    } else {
      // If no page, just set fallback
      document.title = fallbackTitle || 'Default Title';
      if (fallbackDescription) {
        const metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        metaDesc.content = fallbackDescription;
        document.head.appendChild(metaDesc);
      }
    }

    // Cleanup function to remove added meta tags on unmount
    return () => {
      // Optionally remove dynamic meta tags, but usually not needed as page changes
    };
  }, [page, language, fallbackTitle, fallbackDescription]);

  return null;
};

export default SEO;
