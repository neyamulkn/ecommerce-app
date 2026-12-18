import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import api from '@backend/api/axios';
import { getBrowserTimezone } from '@backend/utils/adminDateTimeFormat';

import { clampNumber, resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

import SiteSelect from '@/shared/ui/SiteSelect';

/** Same limits as the server (ContactFormSubmissionService::rulesFor), so the browser stops overlong input first. */
const INPUT_MAX_LENGTH = { email: 254, tel: 32, url: 2048 };

const getSetting = (settings, key, fallback) => settings?.[key] ?? fallback;

/** Field values passed in the page URL (`/contact?full_name=...&message=...`), e.g. from an "Apply" dialog. Not in the admin. */
const queryPrefill = () => {
    if (typeof window === 'undefined' || window.location.pathname.startsWith('/admin')) return new URLSearchParams();

    return new URLSearchParams(window.location.search);
};

const FORM_SHADOWS = {
    none: 'none',
    soft: '0 12px 32px rgba(15, 23, 42, 0.08)',
    medium: '0 18px 45px rgba(15, 23, 42, 0.13)',
    strong: '0 24px 60px rgba(15, 23, 42, 0.18)',
};

export default function ContactForm({ data = {}, settings = {}, deviceType }) {
    const [submitted, setSubmitted] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorText, setErrorText] = useState('');

    const title = String(data?.title || '').trim();
    const subtitle = String(data?.subtitle || '').trim();

    const fields = normalizeFields(data);
    const prefill = queryPrefill();

    const submitText = String(data?.submitText || 'Send Message');
    const successMessage = String(data?.successMessage || 'Thanks! Your message has been sent.');
    const privacyNote = String(data?.privacyNote ?? 'Your details are kept private and secure.').trim();
    const submissionToken = String(data?.submissionToken || '');
    const buttonAlignValue = getSetting(settings, 'buttonAlign', 'center');
    const buttonAlign = buttonAlignValue === 'left' || buttonAlignValue === 'right' ? buttonAlignValue : 'center';
    const buttonWidthMode = getSetting(settings, 'buttonWidthMode', 'full') === 'fixed' ? 'fixed' : 'full';
    const buttonWidth = clampNumber(getSetting(settings, 'buttonWidth', 220), 120, 500, 220);

    const activeDevice = resolveActiveDevice(deviceType);
    const formMaxWidth = clampNumber(getSetting(settings, 'formMaxWidth', 760), 360, 1400, 760);
    const formAlign = ['left', 'center', 'right'].includes(String(getSetting(settings, 'formAlign', 'center')))
        ? String(getSetting(settings, 'formAlign', 'center'))
        : 'center';
    const panelPadding = resolveResponsiveNumber(
        getSetting(settings, 'panelPaddingByDevice', {}),
        activeDevice,
        activeDevice === 'mobile' ? 18 : 24,
        0,
        64
    );
    const panelRadius = clampNumber(getSetting(settings, 'panelRadius', 20), 0, 48, 20);
    const panelShadow = String(getSetting(settings, 'panelShadow', 'soft'));
    const panelBg = String(getSetting(settings, 'panelBg', '#ffffff'));
    const panelBorderColor = String(getSetting(settings, 'panelBorderColor', '#e5e7eb'));

    const gap = clampNumber(getSetting(settings, 'fieldGap', 16), 6, 32, 16);
    const inputHeight = clampNumber(getSetting(settings, 'inputHeight', 48), 36, 72, 48);
    const radius = clampNumber(getSetting(settings, 'radius', 10), 0, 24, 10);
    const textareaHeight = clampNumber(getSetting(settings, 'textareaHeight', 120), 80, 320, 120);
    const headingAlign = ['left', 'center', 'right'].includes(String(getSetting(settings, 'headingAlign', 'left')))
        ? String(getSetting(settings, 'headingAlign', 'left'))
        : 'left';
    const titleSize = resolveResponsiveNumber(
        getSetting(settings, 'titleSizeByDevice', {}),
        activeDevice,
        activeDevice === 'mobile' ? 22 : 24,
        16,
        56
    );
    const subtitleSize = resolveResponsiveNumber(
        getSetting(settings, 'subtitleSizeByDevice', {}),
        activeDevice,
        activeDevice === 'mobile' ? 13 : 14,
        11,
        28
    );
    const labelSize = clampNumber(getSetting(settings, 'labelSize', 13), 10, 20, 13);
    const inputTextSize = clampNumber(getSetting(settings, 'inputTextSize', 14), 11, 22, 14);

    const labelColor = String(getSetting(settings, 'labelColor', '#374151'));
    const textColor = String(getSetting(settings, 'textColor', '#111827'));
    const placeholderColor = String(getSetting(settings, 'placeholderColor', '#9ca3af'));
    const inputBg = String(getSetting(settings, 'inputBg', '#ffffff'));
    const inputBorderColor = String(getSetting(settings, 'inputBorderColor', '#d1d5db'));
    const focusColor = String(getSetting(settings, 'focusColor', '#2563eb'));
    const requiredColor = String(getSetting(settings, 'requiredColor', '#ef4444'));
    const titleColor = String(getSetting(settings, 'titleColor', '#111827'));
    const subtitleColor = String(getSetting(settings, 'subtitleColor', '#6b7280'));
    const buttonBg = String(getSetting(settings, 'buttonBg', '#2563eb'));
    const buttonTextColor = String(getSetting(settings, 'buttonTextColor', '#ffffff'));
    const buttonHoverBg = String(getSetting(settings, 'buttonHoverBg', '#1d4ed8'));
    const buttonHeight = clampNumber(getSetting(settings, 'buttonHeight', 48), 36, 72, 48);
    const buttonRadius = clampNumber(getSetting(settings, 'buttonRadius', 10), 0, 32, 10);
    const buttonFontSize = clampNumber(getSetting(settings, 'buttonFontSize', 14), 11, 22, 14);
    const privacyNoteColor = String(getSetting(settings, 'privacyNoteColor', '#64748b'));
    const privacyNoteSize = clampNumber(getSetting(settings, 'privacyNoteSize', 12), 10, 18, 12);
    const privacyNoteGap = clampNumber(getSetting(settings, 'privacyNoteGap', 10), 4, 24, 10);

    const choicePills = getSetting(settings, 'choiceStyle', 'checkbox') === 'pill';

    const justify = buttonAlign === 'left' ? 'flex-start' : (buttonAlign === 'right' ? 'flex-end' : 'center');

    const onSubmit = async (e) => {
        e.preventDefault();
        setErrorText('');

        const form = e.currentTarget;
        const formData = new FormData(form);
        const values = fields.reduce((result, field, index) => {
            const fieldName = `field[${index}]`;
            let value = '';

            if (field.type === 'checkbox') {
                value = formData.get(fieldName) === '1';
            } else if (field.type === 'checkboxes') {
                value = formData.getAll(fieldName).join(', ');
            } else if (field.type === 'radio') {
                value = formData.get(fieldName) || '';
            } else {
                value = formData.get(fieldName) || '';
            }

            result[field.key] = value;

            return result;
        }, {});

        const payload = {
            token: submissionToken,
            values,
            website: String(formData.get('website') || ''),
            visitor: {
                timezone: getBrowserTimezone() || '',
                language: navigator.language || '',
            },
        };

        try {
            setIsSubmitting(true);

            if (!submissionToken) {
                throw new Error('Form submission is available on the published page.');
            }

            // Call the backend API
            const response = await api.post('/contact-form/submit', payload, {
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
            });

            if (response.data?.success !== true) {
                throw new Error(response.data?.message || 'Failed to submit form');
            }

            setSubmitted(true);
            form.reset();
        } catch (error) {
            const msg =
                error?.response?.data?.message ||
                error?.response?.data?.errors && Object.values(error.response.data.errors).flat().join(', ') ||
                error?.message ||
                'Unable to submit form.';
            setErrorText(msg);
            setSubmitted(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <section
            className="box-border space-y-5"
            style={{
                width: '100%',
                maxWidth: `min(100%, ${formMaxWidth}px)`,
                marginLeft: formAlign === 'right' || formAlign === 'center' ? 'auto' : 0,
                marginRight: formAlign === 'left' || formAlign === 'center' ? 'auto' : 0,
                padding: `${panelPadding}px`,
                border: `1px solid ${panelBorderColor}`,
                borderRadius: `${panelRadius}px`,
                backgroundColor: panelBg,
                boxShadow: FORM_SHADOWS[panelShadow] || FORM_SHADOWS.soft,
                '--contact-placeholder': placeholderColor,
                '--contact-focus': focusColor,
                '--contact-button-hover': buttonHoverBg,
                '--contact-field-gap': `${gap}px`,
            }}
        >
            {(title || subtitle) ? (
                <header className="space-y-1.5" style={{ textAlign: headingAlign }}>
                    {title ? (
                        <h3 className="font-semibold" style={{ color: titleColor, fontSize: `${titleSize}px`, lineHeight: 1.25 }}>
                            {title}
                        </h3>
                    ) : null}
                    {subtitle ? (
                        <p style={{ color: subtitleColor, fontSize: `${subtitleSize}px`, lineHeight: 1.6 }}>
                            {subtitle}
                        </p>
                    ) : null}
                </header>
            ) : null}

            {submitted ? (
                <div className="rounded border border-green-200 bg-green-50 px-4 py-4 text-sm text-green-700 text-center">
                    {successMessage}
                </div>
            ) : null}

            {errorText ? (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorText}</div>
            ) : null}

            <form className="space-y-3" onSubmit={onSubmit}>
                <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
                    <label htmlFor="contact-form-website">Leave this field empty</label>
                    <input
                        id="contact-form-website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                    />
                </div>
                <style>{`
                    .contact-form-control::placeholder { color: var(--contact-placeholder); opacity: 1; }
                    .contact-form-control:focus { border-color: var(--contact-focus); box-shadow: 0 0 0 3px color-mix(in srgb, var(--contact-focus) 16%, transparent); outline: none; }
                    .contact-choice-pill { position: relative; transition: background-color .2s, color .2s, border-color .2s; }
                    .contact-choice-pill input { position: absolute; opacity: 0; pointer-events: none; }
                    .contact-choice-pill:has(input:checked) { background-color: var(--contact-focus); border-color: var(--contact-focus) !important; color: #fff !important; }
                    .contact-choice-pill:has(input:focus-visible) { outline: 2px solid var(--contact-focus); outline-offset: 2px; }
                    .contact-form-submit:hover:not(:disabled) { background-color: var(--contact-button-hover) !important; transform: translateY(-1px); }
                    @media (min-width: 640px) and (max-width: 1023px) { .contact-form-field[data-field-width="33"] { width: calc(50% - (var(--contact-field-gap) / 2)) !important; } }
                    @media (max-width: 639px) { .contact-form-field { width: 100% !important; } }
                `}</style>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${gap}px` }}>
                    {fields.map((field, index) => {
                        let fieldWidth = '100%';
                        if (activeDevice !== 'mobile' && field.width === 50) {
                            fieldWidth = `calc(50% - ${gap / 2}px)`;
                        } else if (activeDevice === 'tablet' && field.width === 33) {
                            fieldWidth = `calc(50% - ${gap / 2}px)`;
                        } else if (activeDevice === 'desktop' && field.width === 33) {
                            fieldWidth = `calc((100% - ${gap * 2}px) / 3)`;
                        }
                        const fieldGap = `${Math.max(4, gap / 2)}px`;
                        const fieldName = `field[${index}]`;

                        return (
                            <div
                                key={field.key}
                                className="contact-form-field"
                                data-field-width={field.width}
                                style={{
                                    width: fieldWidth,
                                    minWidth: 0,
                                    display: 'grid',
                                    gap: fieldGap,
                                    boxSizing: 'border-box',
                                }}
                            >
                                {!['checkbox', 'checkboxes', 'radio'].includes(field.type) ? (
                                    <label htmlFor={`${fieldName}-control`} style={{ color: labelColor, fontSize: `${labelSize}px`, fontWeight: 500 }}>
                                        {field.label}
                                        {field.required && <span style={{ color: requiredColor, marginLeft: '4px' }}>*</span>}
                                    </label>
                                ) : null}

                                {field.type === 'textarea' ? (
                                    <textarea
                                        name={fieldName}
                                        id={`${fieldName}-control`}
                                        required={field.required}
                                        placeholder={field.placeholder}
                                        maxLength={5000}
                                        rows={4}
                                        defaultValue={prefill.get(field.key) ?? undefined}
                                        className="contact-form-control resize-y border px-3 py-2 transition"
                                        style={{
                                            color: textColor,
                                            backgroundColor: inputBg,
                                            borderColor: inputBorderColor,
                                            borderRadius: `${radius}px`,
                                            width: '100%',
                                            minWidth: 0,
                                            boxSizing: 'border-box',
                                            minHeight: `${textareaHeight}px`,
                                            fontSize: `${inputTextSize}px`,
                                        }}
                                    />
                                ) : null}

                                {field.type === 'select' ? (
                                    <SiteSelect
                                        name={fieldName}
                                        id={`${fieldName}-control`}
                                        required={field.required}
                                        className="contact-form-control border px-3 transition"
                                        style={{
                                            height: `${inputHeight}px`,
                                            color: textColor,
                                            backgroundColor: inputBg,
                                            borderColor: inputBorderColor,
                                            borderRadius: `${radius}px`,
                                            width: '100%',
                                            minWidth: 0,
                                            boxSizing: 'border-box',
                                            fontSize: `${inputTextSize}px`,
                                        }}
                                        defaultValue={field.options.includes(prefill.get(field.key)) ? prefill.get(field.key) : ''}
                                    >
                                        <option value="" disabled>{field.placeholder || `Select ${field.label}`}</option>
                                        {field.options.map((option) => (
                                            <option key={option} value={option}>{option}</option>
                                        ))}
                                    </SiteSelect>
                                ) : null}

                                {field.type === 'radio' ? (
                                    <fieldset id={`${fieldName}-control`} className="space-y-2">
                                        <legend style={{ color: labelColor, fontSize: `${labelSize}px`, fontWeight: 500 }}>
                                            {field.label}
                                            {field.required && <span style={{ color: requiredColor, marginLeft: '4px' }}>*</span>}
                                        </legend>
                                        {field.options.map((option) => (
                                            <label key={option} className="flex items-center gap-2" style={{ color: textColor, fontSize: `${inputTextSize}px` }}>
                                                <input type="radio" name={fieldName} value={option} required={field.required} style={{ accentColor: focusColor }} />
                                                {option}
                                            </label>
                                        ))}
                                    </fieldset>
                                ) : null}

                                {field.type === 'checkboxes' ? (
                                    <fieldset id={`${fieldName}-control`} className="flex flex-wrap gap-2">
                                        <legend className={choicePills ? 'sr-only' : 'mb-2'} style={{ color: labelColor, fontSize: `${labelSize}px`, fontWeight: 500 }}>
                                            {field.label}
                                            {field.required && <span style={{ color: requiredColor, marginLeft: '4px' }}>*</span>}
                                        </legend>
                                        {field.options.map((option) => (
                                            <label
                                                key={option}
                                                className={`inline-flex cursor-pointer items-center gap-2 border ${choicePills ? 'contact-choice-pill' : 'px-3 py-1.5'}`}
                                                style={{
                                                    color: textColor,
                                                    fontSize: `${inputTextSize}px`,
                                                    borderColor: inputBorderColor,
                                                    borderRadius: '999px',
                                                    ...(choicePills ? { padding: '15px 20px', lineHeight: 1, fontWeight: 500 } : null),
                                                }}
                                            >
                                                <input type="checkbox" name={fieldName} value={option} style={{ accentColor: focusColor }} />
                                                {option}
                                            </label>
                                        ))}
                                    </fieldset>
                                ) : null}

                                {field.type === 'checkbox' ? (
                                    <label className="flex items-start gap-2.5" style={{ color: textColor, fontSize: `${inputTextSize}px`, lineHeight: 1.5 }}>
                                        <input type="checkbox" name={fieldName} value="1" required={field.required} className="mt-0.5" style={{ accentColor: focusColor }} />
                                        <span>
                                            {field.placeholder || field.label}
                                            {field.required && <span style={{ color: requiredColor, marginLeft: '4px' }}>*</span>}
                                        </span>
                                    </label>
                                ) : null}

                                {!['textarea', 'select', 'radio', 'checkbox', 'checkboxes'].includes(field.type) ? (
                                    <input
                                        name={fieldName}
                                        id={`${fieldName}-control`}
                                        type={field.type || 'text'}
                                        required={field.required}
                                        placeholder={field.placeholder}
                                        maxLength={INPUT_MAX_LENGTH[field.type] ?? (/(^|_)name$/.test(field.key) ? 150 : 500)}
                                        pattern={field.type === 'tel' ? '[0-9+\\(\\)\\-.\\s]{5,32}' : undefined}
                                        defaultValue={prefill.get(field.key) ?? undefined}
                                        className="contact-form-control border px-3 transition"
                                        style={{
                                            height: `${inputHeight}px`,
                                            color: textColor,
                                            backgroundColor: inputBg,
                                            borderColor: inputBorderColor,
                                            borderRadius: `${radius}px`,
                                            width: '100%',
                                            minWidth: 0,
                                            boxSizing: 'border-box',
                                            fontSize: `${inputTextSize}px`,
                                        }}
                                    />
                                ) : null}
                            </div>
                        );
                    })}
                </div>

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: justify,
                        gap: privacyNote ? `${privacyNoteGap}px` : 0,
                        marginTop: `${gap}px`,
                    }}
                >
                    <button
                        type="submit"
                        className="contact-form-submit px-4 font-semibold transition duration-200 disabled:cursor-not-allowed"
                        disabled={isSubmitting}
                        style={{
                            width: buttonWidthMode === 'full' ? '100%' : `min(100%, ${buttonWidth}px)`,
                            maxWidth: '100%',
                            boxSizing: 'border-box',
                            backgroundColor: buttonBg,
                            color: buttonTextColor,
                            borderRadius: `${buttonRadius}px`,
                            height: `${buttonHeight}px`,
                            fontSize: `${buttonFontSize}px`,
                            opacity: isSubmitting ? 0.8 : 1,
                        }}
                    >
                        {isSubmitting ? 'Submitting...' : submitText}
                    </button>
                    {privacyNote ? (
                        <div
                            className="flex max-w-full items-center gap-1.5"
                            style={{
                                color: privacyNoteColor,
                                fontSize: `${privacyNoteSize}px`,
                                lineHeight: 1.5,
                                textAlign: buttonAlign,
                            }}
                        >
                            <ShieldCheck size={Math.min(20, privacyNoteSize + 2)} className="shrink-0" aria-hidden="true" />
                            <span className="min-w-0">{privacyNote}</span>
                        </div>
                    ) : null}
                </div>
            </form>
        </section>
    );
}

const slugify = (value, fallback = 'field') => {
    const slug = String(value || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return slug || fallback;
};

const parseOptions = (rawOptions) => String(rawOptions || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const normalizeFields = (content = {}) => {
    const source = Array.isArray(content?.fields) ? content.fields : [];
    const usedKeys = new Set();

    return source.map((item, index) => {
        const fallbackKey = `field_${index + 1}`;
        let key = slugify(item?.key || item?.label, fallbackKey);
        while (usedKeys.has(key)) key = `${key}_${index + 1}`;
        usedKeys.add(key);

        return {
            key,
            type: String(item?.type || 'text').toLowerCase(),
            label: String(item?.label || `Field ${index + 1}`),
            placeholder: String(item?.placeholder || ''),
            required: Boolean(item?.required),
            width: [33, 50].includes(Number(item?.width)) ? Number(item.width) : 100,
            options: parseOptions(item?.options),
        };
    });
};
