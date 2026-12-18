import { IconBrandInstagram, IconBrandMessenger, IconBrandWhatsapp } from "@tabler/icons-react";

import { cn } from "@backend/lib/utils";

import { channelMeta } from "../services/conversationsService";

// Inline styles, not Tailwind classes: module bundles ship no CSS, so
// arbitrary colours missing from the host stylesheet would render blank.
const BRANDS = {
    whatsapp: { icon: IconBrandWhatsapp, background: "#25D366" },
    messenger: { icon: IconBrandMessenger, background: "linear-gradient(135deg, #00B2FF, #006AFF)" },
    instagram: { icon: IconBrandInstagram, background: "linear-gradient(45deg, #FEDA75, #D62976 50%, #4F5BD5)" },
};

/**
 * The platform's own mark on its brand colour, so channels are recognisable
 * at a glance instead of by a text code.
 */
export default function ChannelIcon({ channel, size = 20, className }) {
    const brand = BRANDS[channel] || BRANDS.whatsapp;
    const Icon = brand.icon;

    return (
        <span
            title={channelMeta(channel).label}
            className={cn("inline-flex shrink-0 items-center justify-center rounded-full text-white", className)}
            style={{ width: size, height: size, background: brand.background }}
        >
            <Icon size={Math.round(size * 0.66)} stroke={2} />
        </span>
    );
}
