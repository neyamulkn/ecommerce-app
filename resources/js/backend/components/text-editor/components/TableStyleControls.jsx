import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const scopes = ['cell', 'row', 'column', 'table'];
const tableActions = [
    ['insertRowAbove', 'Insert row above', ArrowUp],
    ['insertRowBelow', 'Insert row below', ArrowDown],
    ['insertColumnLeft', 'Insert column left', ArrowLeft],
    ['insertColumnRight', 'Insert column right', ArrowRight],
    ['deleteRow', 'Delete row', Trash2],
    ['deleteColumn', 'Delete column', Trash2],
];

export default function TableStyleControls({ activeCell, visible, scope, setScope, onAction, onApply, onClear }) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState(null);
    const panelRef = useRef(null);

    useEffect(() => {
        if (!visible) return undefined;
        const updatePosition = () => {
            const cell = activeCell;
            if (!cell?.isConnected) { setPosition(null); return; }
            const rect = cell.getBoundingClientRect();
            const editorRect = cell.closest('.ql-editor')?.getBoundingClientRect();
            if (rect.bottom < Math.max(0, editorRect?.top || 0) || rect.top > Math.min(window.innerHeight, editorRect?.bottom || window.innerHeight)) {
                setPosition(null);
                return;
            }
            setPosition({
                top: Math.max(8, Math.min(rect.top, window.innerHeight - 340)),
                left: Math.max(8, Math.min(rect.left - 14, window.innerWidth - 40)),
            });
        };
        const dismiss = (event) => {
            if (!panelRef.current?.contains(event.target)) setOpen(false);
        };
        const escape = (event) => { if (event.key === 'Escape') setOpen(false); };
        let frame = null;
        const schedulePosition = () => {
            if (frame !== null) return;
            frame = window.requestAnimationFrame(() => {
                frame = null;
                updatePosition();
            });
        };
        updatePosition();
        window.addEventListener('scroll', schedulePosition, true);
        window.addEventListener('resize', schedulePosition);
        document.addEventListener('pointerdown', dismiss);
        document.addEventListener('keydown', escape);
        return () => {
            if (frame !== null) window.cancelAnimationFrame(frame);
            window.removeEventListener('scroll', schedulePosition, true);
            window.removeEventListener('resize', schedulePosition);
            document.removeEventListener('pointerdown', dismiss);
            document.removeEventListener('keydown', escape);
        };
    }, [visible, activeCell]);

    if (!visible || !position) return null;
    return createPortal(
        <div ref={panelRef} className='table-context-tools' style={position}>
            <button type='button' className='table-context-trigger' title='Table tools' aria-label='Table tools' aria-expanded={open} onPointerDown={(event) => event.preventDefault()} onClick={() => setOpen((current) => !current)}>⋯</button>
            {open && <div className='table-style-controls table-context-panel' role='region' aria-label='Table tools' style={{ left: Math.min(0, window.innerWidth - position.left - Math.min(496, window.innerWidth - 16)), maxHeight: Math.max(120, window.innerHeight - position.top - 48) }}>
            <div className='table-context-structure'>
            <strong className='table-context-section-title'>Table tools</strong>
            <div className='table-context-actions'>
                {tableActions.map(([action, label, Icon]) => (
                    <button key={action} type='button' onPointerDown={(event) => event.preventDefault()} onClick={() => { onAction(action); setOpen(false); }} title={label}>
                        <Icon size={15} aria-hidden='true' />
                        <span>{label}</span>
                    </button>
                ))}
            </div>
            </div>
            <div className='table-context-styles'>
            <strong className='table-context-section-title'>Table style</strong>
            <label>Apply to <select value={scope} onChange={(event) => setScope(event.target.value)}>
                {scopes.map((value) => <option key={value}>{value}</option>)}
            </select></label>
            <label>
                Background
                <input type='color' defaultValue='#ffffff' onChange={(event) => onApply('backgroundColor', event.target.value)} />
                <button type='button' title='Reset background color' onClick={() => onClear('backgroundColor')}>Reset</button>
            </label>
            <label>
                Text
                <input type='color' defaultValue='#111827' onChange={(event) => onApply('color', event.target.value)} />
                <button type='button' title='Reset text color' onClick={() => onClear('color')}>Reset</button>
            </label>
            <label>
                Align
                <select defaultValue='' onChange={(event) => onApply('textAlign', event.target.value)}>
                    <option value=''>Default</option>
                    <option value='left'>Left</option>
                    <option value='center'>Center</option>
                    <option value='right'>Right</option>
                    <option value='justify'>Justify</option>
                </select>
            </label>
            <label>
                Vertical
                <select defaultValue='top' onChange={(event) => onApply('verticalAlign', event.target.value)}>
                    <option value='top'>Top</option>
                    <option value='middle'>Middle</option>
                    <option value='bottom'>Bottom</option>
                </select>
            </label>
            <label>
                Padding
                <select defaultValue='' onChange={(event) => onApply('padding', event.target.value)}>
                    <option value=''>Default</option>
                    <option value='0px'>0</option>
                    <option value='4px'>4 px</option>
                    <option value='8px'>8 px</option>
                    <option value='12px'>12 px</option>
                    <option value='16px'>16 px</option>
                    <option value='24px'>24 px</option>
                </select>
            </label>
            <label>
                Border
                <input type='color' defaultValue='#cbd5e1' onChange={(event) => onApply('borderColor', event.target.value)} />
            <select defaultValue='1px' onChange={(event) => onApply('borderWidth', event.target.value)} title='Cell border width'>
                <option value='0px'>No border</option>
                <option value='1px'>1 px</option>
                <option value='2px'>2 px</option>
                <option value='3px'>3 px</option>
                <option value='4px'>4 px</option>
            </select>
            </label>
            </div>
            </div>}
        </div>, document.body
    );
}
