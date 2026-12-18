import { useEffect, useState } from 'react';

import { useOptionalFrontendSettings } from '@frontend/context/FrontendSettingsContext';

let brandingCache = null;
let brandingRequest = null;

const getBranding = () => {
  if (brandingCache) return Promise.resolve(brandingCache);
  if (brandingRequest) return brandingRequest;

  brandingRequest = fetch('/api/v1/get/site-settings', {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  })
    .then((response) => response.ok ? response.json() : {})
    .then((payload) => {
      brandingCache = payload?.branding_settings || payload?.data?.branding_settings || {};
      return brandingCache;
    })
    .finally(() => {
      brandingRequest = null;
    });

  return brandingRequest;
};

const Logo = ({ data = {}, settings = {} }) => {
  const logo = settings?.logo || {};
  const frontendSettings = useOptionalFrontendSettings();
  const [branding, setBranding] = useState(brandingCache || {});
  const useBranding = (data.logoSource || 'branding') === 'branding';

  useEffect(() => {
    if (!useBranding || frontendSettings) return undefined;

    let active = true;
    getBranding()
      .then((value) => {
        if (active) setBranding(value);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [frontendSettings, useBranding]);

  const brandingKey = data.brandingKey || 'main_logo';
  const resolvedBranding = frontendSettings?.branding || branding;
  const src = useBranding
    ? resolvedBranding?.[brandingKey] || resolvedBranding?.main_logo || data.src
    : data.src;

  if (!src) {
    return (
      <div className="rounded border border-dashed border-gray-300 px-3 py-2 text-xs text-gray-400">
        Add a logo in Branding Settings or choose a custom logo.
      </div>
    );
  }

  return (
  <a href={data.link || '/'}>
    <img
      src={src}
      alt={data.alt || 'Logo'}
      width={logo.width ?? data.width ?? 120}
      height={logo.height ?? data.height ?? 40}
      style={{ display: 'block', objectFit: logo.objectFit || 'contain', maxWidth: '100%' }}
    />
  </a>
  );
};

export default Logo;
