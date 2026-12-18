import useLanguageSwitcher from "../hooks/useLanguageSwitcher";

import SiteSelect from '@/shared/ui/SiteSelect';

export default function LanguageSwitcher({ className = "" }) {
    const { languages, locale, selectLanguage } = useLanguageSwitcher();

    if (languages.length === 0) return null;

    const handleChange = (event) => {
        selectLanguage(event.target.value);
    };

    return (
        <SiteSelect
            value={locale}
            onChange={handleChange}
            className={`border rounded px-2 py-1 ${className}`}
        >
            {languages.map((language) => (
                <option key={language.code} value={language.code}>
                    {language.label}
                </option>
            ))}
        </SiteSelect>
    );
}
