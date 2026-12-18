import { ArrowRight, Bell, Mail, Send } from 'lucide-react';
import { useId, useState } from 'react';

import { subscribeToNewsletter } from '@frontend/services/newsletterService';

import { clampNumber, resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

const icons = { Send, ArrowRight, Mail };

export default function Newsletter({ data = {}, settings = {}, deviceType }) {
    const id = useId();
    const [status, setStatus] = useState('idle');
    const [error, setError] = useState('');
    const design = settings.newsletter || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const buttonMode = data.buttonMode || 'text';
    const ButtonIcon = icons[data.buttonIcon] || Send;
    const buttonText = String(data.buttonText || 'Subscribe');
    const size = (key, fallback, min, max) => resolveResponsiveNumber(design[key], activeDevice, fallback, min, max);
    const joined = design.formStyle === 'joined' && !data.showName && design.layout !== 'stacked';
    const radius = clampNumber(design.inputRadius, 0, 100, 10);
    const inputStyle = { width: '100%', minWidth: 0, height: size('inputHeight', 52, 36, 80), borderRadius: radius, border: joined ? 'none' : '1px solid ' + (design.inputBorderColor || '#d1d5db'), backgroundColor: joined ? 'transparent' : design.inputBgColor || '#ffffff', color: design.inputTextColor || '#111827', padding: '0 16px', fontSize: size('textSize', 16, 12, 24) };
    const buttonSize = size('buttonSize', inputStyle.height, 24, 80);
    const submit = async (event) => {
        event.preventDefault();
        if (status === 'loading') return;
        if (window.location.pathname.startsWith('/admin')) { setError('Subscriptions are available on the published page.'); return; }
        const form = event.currentTarget;
        const values = new FormData(form);
        setStatus('loading'); setError('');
        try {
            await subscribeToNewsletter({ email: values.get('email'), name: data.showName ? values.get('name') : undefined, website: values.get('website') });
            setStatus('success'); form.reset();
        } catch (failure) {
            setStatus('error');
            setError(failure.response?.data?.errors ? Object.values(failure.response.data.errors).flat().join(' ') : failure.response?.data?.message || failure.message || 'Unable to subscribe. Please try again.');
        }
    };
    const stacked = !joined && (design.layout === 'stacked' || (deviceType && activeDevice === 'mobile'));
    return <section className="mx-auto min-w-0 w-full" style={{ maxWidth: size('maxWidth', 760, 240, 1400), textAlign: design.alignment || 'left' }}>
        {data.title ? <h2 className="mb-3 font-semibold" style={{ fontSize: size('titleSize', 32, 18, 64), color: design.titleColor || '#111827' }}>{data.title}</h2> : null}
        {data.description ? <p className="mb-5" style={{ color: design.textColor || '#475569' }}>{data.description}</p> : null}
        <form onSubmit={submit} aria-label="Newsletter subscription">
            <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            <div className={stacked ? 'flex flex-col' : joined || deviceType ? 'flex flex-row items-center' : 'flex flex-col sm:flex-row'} style={{ gap: clampNumber(design.gap, 0, 40, 12), ...(joined ? { padding: size('joinedPadding', 10, 0, 30), borderRadius: radius, backgroundColor: design.inputBgColor || '#ffffff', border: '1px solid ' + (design.inputBorderColor || 'transparent') } : {}) }}>
                {data.showName ? <div className="min-w-0 flex-1">
                    {data.nameLabel ? <label htmlFor={id + '-name'} className="mb-1 block text-sm" style={{ color: design.textColor || '#475569' }}>{data.nameLabel}</label> : null}
                    <input id={id + '-name'} name="name" type="text" maxLength={120} autoComplete="given-name" placeholder={data.namePlaceholder || 'Your name'} aria-label={data.nameLabel || 'Your name'} style={inputStyle} />
                </div> : null}
                <div className="min-w-0 flex-1">
                    {data.emailLabel ? <label htmlFor={id + '-email'} className="mb-1 block text-sm" style={{ color: design.textColor || '#475569' }}>{data.emailLabel}</label> : null}
                    <input id={id + '-email'} name="email" type="email" required maxLength={254} autoComplete="email" placeholder={data.emailPlaceholder || 'Email address'} aria-label={data.emailLabel || 'Email address'} style={inputStyle} />
                </div>
                <button type="submit" disabled={status === 'loading'} aria-label={buttonText} title={buttonText} className="flex w-full shrink-0 cursor-pointer sm:w-auto items-center justify-center gap-2 self-center bg-[var(--newsletter-button-bg)] transition-colors duration-500 hover:bg-[var(--newsletter-button-hover)] focus-visible:bg-[var(--newsletter-button-hover)] disabled:cursor-wait disabled:opacity-60"
                    style={{ width: stacked ? '100%' : joined ? buttonMode === 'icon' ? buttonSize : 'auto' : undefined, minWidth: buttonMode === 'icon' ? buttonSize : undefined, height: buttonSize, padding: buttonMode === 'icon' ? 0 : '0 24px', borderRadius: clampNumber(design.buttonRadius, 0, 100, 10), '--newsletter-button-bg': design.buttonBgColor || '#2563eb', '--newsletter-button-hover': design.buttonHoverBgColor || design.buttonBgColor || '#2563eb', color: design.buttonTextColor || '#ffffff', fontSize: inputStyle.fontSize, fontWeight: 600 }}>
                    {status === 'loading' ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <>{buttonMode !== 'icon' ? buttonText : null}{buttonMode !== 'text' ? <ButtonIcon size={20} aria-hidden="true" /> : null}</>}
                </button>
            </div>
            {status === 'success' ? <p role="status" className="mt-3 text-sm" style={{ color: design.textColor || '#166534' }}>{data.successMessage || 'Thanks for subscribing!'}</p> : error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : data.note ? <div className="mt-4 flex items-center gap-3 text-sm" style={{ color: design.textColor || '#64748b', fontSize: size('noteSize', 14, 10, 24), lineHeight: 1.5 }}>{data.noteIcon === 'Bell' ? <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: design.inputBgColor || '#ffffff', color: design.buttonBgColor || '#2563eb' }}><Bell size={18} aria-hidden="true" /></span> : null}<p>{data.note}</p></div> : null}
        </form>
    </section>;
}
