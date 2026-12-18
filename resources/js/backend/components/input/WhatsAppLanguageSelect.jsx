export const WHATSAPP_TEMPLATE_LANGUAGES = [
    ["en_US", "English (US)"],
    ["en_GB", "English (UK)"],
    ["bn", "Bengali"],
    ["hi", "Hindi"],
    ["ur", "Urdu"],
    ["ar", "Arabic"],
    ["es", "Spanish"],
    ["es_MX", "Spanish (Mexico)"],
    ["fr", "French"],
    ["de", "German"],
    ["it", "Italian"],
    ["pt_BR", "Portuguese (Brazil)"],
    ["pt_PT", "Portuguese (Portugal)"],
    ["tr", "Turkish"],
    ["id", "Indonesian"],
    ["ms", "Malay"],
    ["th", "Thai"],
    ["vi", "Vietnamese"],
    ["ru", "Russian"],
    ["uk", "Ukrainian"],
    ["zh_CN", "Chinese (Simplified)"],
    ["zh_HK", "Chinese (Hong Kong)"],
    ["zh_TW", "Chinese (Traditional)"],
    ["ja", "Japanese"],
    ["ko", "Korean"],
    ["nl", "Dutch"],
    ["pl", "Polish"],
    ["fil", "Filipino"],
    ["ta", "Tamil"],
    ["te", "Telugu"],
    ["gu", "Gujarati"],
    ["pa", "Punjabi"],
    ["ml", "Malayalam"],
    ["mr", "Marathi"],
    ["sw", "Swahili"],
];

export default function WhatsAppLanguageSelect({ className = "", ...props }) {
    return (
        <select
            {...props}
            className={`h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm ${className}`}
        >
            {WHATSAPP_TEMPLATE_LANGUAGES.map(([code, label]) => (
                <option key={code} value={code}>
                    {label} ({code})
                </option>
            ))}
        </select>
    );
}