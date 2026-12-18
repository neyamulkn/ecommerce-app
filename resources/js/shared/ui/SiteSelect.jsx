import { Children, Fragment, forwardRef, isValidElement, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import './SiteSelect.css';

/** Text of an <option>'s children (strings, numbers and nested elements). */
const textOf = (node) => {
    if (node === null || node === undefined || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(textOf).join('');
    if (isValidElement(node)) return textOf(node.props.children);
    return '';
};

/** The <option>/<optgroup> children as a flat list: { value, label, disabled, group }. */
const readOptions = (children, group = '') => {
    const list = [];
    Children.toArray(children).forEach((child) => {
        if (!isValidElement(child)) return;
        if (child.type === Fragment) {
            list.push(...readOptions(child.props.children, group));
        } else if (child.type === 'optgroup') {
            list.push(...readOptions(child.props.children, child.props.label || ''));
        } else if (child.type === 'option') {
            const label = textOf(child.props.children);
            list.push({ value: String(child.props.value ?? label), label, disabled: Boolean(child.props.disabled), group });
        }
    });
    return list;
};

const nativeValueSetter = typeof window !== 'undefined' ? Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set : null;
const LIST_GAP = 6;
const LIST_MAX = 288;

/**
 * A styled drop-in for <select>: same props and <option>/<optgroup> children, and `onChange` still receives the real
 * change event (`event.target.value`, `event.target.name`). A visually hidden native <select> stays in the form, so
 * `name`, `required`, `defaultValue`, refs and FormData behave exactly as before; the visible part is a button that
 * opens a listbox (arrow keys, Home/End, Enter, Esc, type to jump). `className` and `style` dress the button, so it
 * keeps the look of the field it replaces. The list is portalled to <body> so modals and cards never clip it.
 */
const SiteSelect = forwardRef(function SiteSelect({ children, className = '', style, value, defaultValue, onChange, disabled, id, required, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, ...rest }, ref) {
    const native = useRef(null);
    const trigger = useRef(null);
    const list = useRef(null);
    const listId = useId();
    const options = useMemo(() => readOptions(children), [children]);
    const controlled = value !== undefined;
    const [current, setCurrent] = useState(() => String(controlled ? value : defaultValue ?? options[0]?.value ?? ''));
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const [place, setPlace] = useState(null);
    const typed = useRef({ text: '', at: 0 });

    useImperativeHandle(ref, () => native.current, []);

    // The shown value follows the native select: the prop when controlled, otherwise whatever the form holds.
    useEffect(() => {
        if (controlled) setCurrent(String(value ?? ''));
        else if (native.current) setCurrent(native.current.value);
    }, [controlled, value, options]);

    const selectedIndex = options.findIndex((option) => option.value === current);
    const selected = options[selectedIndex] || null;
    // An empty first option ("Select a destination") reads as a placeholder.
    const isPlaceholder = !selected || (selected.value === '' && selectedIndex === 0);

    const choose = (option) => {
        if (!option || option.disabled) return;
        const select = native.current;
        if (select && nativeValueSetter) {
            nativeValueSetter.call(select, option.value);
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (!controlled) setCurrent(option.value);
        setOpen(false);
        trigger.current?.focus();
    };

    const place_ = useCallback(() => {
        const box = trigger.current?.getBoundingClientRect();
        if (!box) return;
        const below = window.innerHeight - box.bottom - LIST_GAP - 8;
        const above = box.top - LIST_GAP - 8;
        const up = below < Math.min(LIST_MAX, 180) && above > below;
        const styles = getComputedStyle(trigger.current);
        setPlace({
            left: Math.max(8, Math.min(box.left, window.innerWidth - Math.max(box.width, 180) - 8)),
            width: Math.max(box.width, 180),
            top: up ? undefined : box.bottom + LIST_GAP,
            bottom: up ? window.innerHeight - box.top + LIST_GAP : undefined,
            maxHeight: Math.max(140, Math.min(LIST_MAX, up ? above : below)),
            accent: styles.getPropertyValue('--primary-color1').trim() || styles.getPropertyValue('--brand-primary').trim(),
            font: styles.fontFamily,
        });
    }, []);

    useLayoutEffect(() => {
        if (!open) return undefined;
        place_();
        const close = (event) => {
            if (trigger.current?.contains(event.target) || list.current?.contains(event.target)) return;
            setOpen(false);
        };
        window.addEventListener('resize', place_);
        window.addEventListener('scroll', place_, true);
        document.addEventListener('pointerdown', close);
        return () => {
            window.removeEventListener('resize', place_);
            window.removeEventListener('scroll', place_, true);
            document.removeEventListener('pointerdown', close);
        };
    }, [open, place_]);

    // Keep the highlighted option in view.
    useEffect(() => {
        if (open && active >= 0) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [open, active]);

    const openList = () => {
        if (disabled) return;
        setActive(selectedIndex >= 0 ? selectedIndex : options.findIndex((option) => !option.disabled));
        setOpen(true);
    };

    const step = (from, direction) => {
        for (let index = from + direction; index >= 0 && index < options.length; index += direction) {
            if (!options[index].disabled) return index;
        }
        return from;
    };

    const jumpTo = (key) => {
        const now = Date.now();
        typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase(), at: now };
        const start = Math.max(active, 0);
        const order = [...options.keys()].map((offset) => (start + offset + (typed.current.text.length === 1 ? 1 : 0)) % options.length);
        const hit = order.find((index) => !options[index].disabled && options[index].label.toLowerCase().startsWith(typed.current.text));
        if (hit === undefined) return;
        if (open) setActive(hit);
        else choose(options[hit]);
    };

    const onKeyDown = (event) => {
        if (disabled) return;
        const { key } = event;
        if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
            event.preventDefault();
            openList();
            return;
        }
        if (open && key === 'Escape') { event.preventDefault(); setOpen(false); return; }
        if (open && key === 'Tab') { setOpen(false); return; }
        if (open && key === 'ArrowDown') { event.preventDefault(); setActive((index) => step(index, 1)); return; }
        if (open && key === 'ArrowUp') { event.preventDefault(); setActive((index) => step(index, -1)); return; }
        if (open && key === 'Home') { event.preventDefault(); setActive(step(-1, 1)); return; }
        if (open && key === 'End') { event.preventDefault(); setActive(step(options.length, -1)); return; }
        if (open && (key === 'Enter' || key === ' ')) { event.preventDefault(); choose(options[active]); return; }
        if (key.length === 1 && /\S/.test(key) && !event.ctrlKey && !event.metaKey && !event.altKey) jumpTo(key);
    };

    let lastGroup = '';

    return (
        <span className={`site-select${open ? ' is-open' : ''}${disabled ? ' is-disabled' : ''}`}>
            <select
                {...rest}
                ref={native}
                className="site-select__native"
                tabIndex={-1}
                aria-hidden="true"
                value={controlled ? value : undefined}
                defaultValue={controlled ? undefined : defaultValue}
                onChange={(event) => {
                    if (!controlled) setCurrent(event.target.value);
                    onChange?.(event);
                }}
                onInvalid={() => trigger.current?.focus()}
                disabled={disabled}
                required={required}
            >
                {children}
            </select>
            <button
                ref={trigger}
                type="button"
                id={id}
                className={`site-select__trigger ${className}`.trim()}
                style={style}
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                aria-describedby={ariaDescribedBy}
                aria-invalid={ariaInvalid}
                aria-required={required || undefined}
                disabled={disabled}
                onClick={() => (open ? setOpen(false) : openList())}
                onKeyDown={onKeyDown}
            >
                <span className={`site-select__value${isPlaceholder ? ' is-placeholder' : ''}`}>{selected?.label || ' '}</span>
                <svg className="site-select__chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 7.5 10 12l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {open && place ? createPortal(
                <ul
                    ref={list}
                    id={listId}
                    role="listbox"
                    className="site-select__list"
                    aria-labelledby={ariaLabelledBy}
                    aria-label={ariaLabelledBy ? undefined : ariaLabel}
                    style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight, fontFamily: place.font, ...(place.accent ? { '--site-select-accent': place.accent } : {}) }}
                >
                    {options.map((option, index) => {
                        const heading = option.group && option.group !== lastGroup ? option.group : '';
                        lastGroup = option.group;
                        return (
                            <Fragment key={`${option.value}-${index}`}>
                                {heading ? <li className="site-select__group" role="presentation">{heading}</li> : null}
                                <li
                                    id={`${listId}-${index}`}
                                    data-index={index}
                                    role="option"
                                    aria-selected={index === selectedIndex}
                                    aria-disabled={option.disabled || undefined}
                                    className={`site-select__option${index === active ? ' is-active' : ''}${index === selectedIndex ? ' is-selected' : ''}${option.value === '' && index === 0 ? ' is-placeholder' : ''}`}
                                    onPointerMove={() => !option.disabled && setActive(index)}
                                    onClick={() => choose(option)}
                                >
                                    <span>{option.label || ' '}</span>
                                    {index === selectedIndex ? <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10.5 3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
                                </li>
                            </Fragment>
                        );
                    })}
                </ul>,
                document.body,
            ) : null}
        </span>
    );
});

export default SiteSelect;
