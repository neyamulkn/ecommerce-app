export default function SizePickerStyles() {
    return (
        <style>
            {`
                .ql-snow .ql-picker.ql-size { width: 54px; }
                .ql-snow .ql-picker.ql-size .ql-picker-options { min-width: 54px; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='8px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='8px']::before { content: '8'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='10px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='10px']::before { content: '10'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='12px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='12px']::before { content: '12'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='14px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='14px']::before { content: '14'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='16px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='16px']::before { content: '16'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='18px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='18px']::before { content: '18'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='24px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='24px']::before { content: '24'; }
                .ql-snow .ql-picker.ql-size .ql-picker-label[data-value='32px']::before,
                .ql-snow .ql-picker.ql-size .ql-picker-item[data-value='32px']::before { content: '32'; }

                /* Keep image alignment working even if wrapper has multiple classes. */
                .ql-editor {
                    --blot-align-left-margin: 0.5rem 1rem 0.5rem 0;
                    --blot-align-center-margin: 1rem auto;
                    --blot-align-right-margin: 0.5rem 0 0.5rem 1rem;
                }
                .ql-editor table {
                    max-width: 100%;
                    table-layout: fixed;
                }
                .text-editor-shell { min-width: 0; }
                .text-editor-shell .ql-container { min-width: 0; }
                .text-editor-shell .ql-editor { overflow-x: auto; }
                .ql-editor td,
                .ql-editor th {
                    box-sizing: border-box;
                    overflow-wrap: anywhere;
                    vertical-align: top;
                }
                .ql-editor .ql-soft-break {
                    display: block;
                }
                .ql-editor hr {
                    margin: 1rem 0;
                    border: 0;
                    border-top: 1px solid #cbd5e1;
                }
                .text-editor-shell.is-fullscreen {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    display: flex;
                    flex-direction: column;
                    background: #fff;
                    padding: 12px;
                }
                .text-editor-shell.is-fullscreen .ql-toolbar {
                    flex: 0 0 auto;
                }
                .text-editor-shell.is-fullscreen .ql-container {
                    min-height: 0;
                    flex: 1 1 auto;
                }
                .text-editor-shell.is-fullscreen .ql-editor {
                    height: 100%;
                    max-height: none;
                    overflow-y: auto;
                }
				body.text-editor-fullscreen-active .z-1200 {
					z-index: 10001;
				}
				body.text-editor-fullscreen-active [data-slot='dialog-overlay'] {
					z-index: 10002;
				}
				body.text-editor-fullscreen-active [data-slot='dialog-content'] {
					z-index: 10003;
				}
                .table-style-controls label {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    color: #475569;
                }
                .table-context-tools { position: fixed; z-index: 10001; }
                .table-context-trigger { width: 26px; height: 26px; border: 1px solid #cbd5e1; border-radius: 50%; background: #fff; color: #475569; font-size: 20px; line-height: 20px; box-shadow: 0 2px 8px rgb(15 23 42 / 12%); }
                .table-context-trigger:hover { background: #e0f2fe; color: #0369a1; }
                .table-context-panel { position: absolute; top: 30px; width: min(480px, calc(100vw - 32px)); padding: 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: white; box-shadow: 0 10px 30px rgb(15 23 42 / 18%); overflow-y: auto; font-size: 12px; display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 12px; }
                .table-context-actions { display: grid; gap: 4px; margin: 8px 0; }
                .table-style-controls.table-context-panel .table-context-actions button {
                    display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; border: 0;
                    border-radius: 5px; padding: 7px 9px; min-height: 32px;
                    background: transparent; font-size: 12px;
                }
                .table-style-controls.table-context-panel .table-context-actions button:hover { background: #eff6ff; }
                .table-style-controls.table-context-panel .table-context-actions button:nth-last-child(-n+2) { color: #dc2626; }
                .table-context-section-title { display: block; color: #334155; padding: 4px 0 8px; font-size: 12px; }
                .table-context-styles { border-left: 1px solid #e2e8f0; padding-left: 12px; }
                @media (max-width: 520px) {
                    .table-context-panel { grid-template-columns: minmax(0, 1fr); width: min(280px, calc(100vw - 32px)); }
                    .table-context-styles { border-left: 0; padding-left: 0; border-top: 1px solid #e2e8f0; padding-top: 8px; }
                }
                .table-context-styles summary { cursor: pointer; font-weight: 600; color: #0369a1; padding: 4px 0 8px; }
                .table-style-controls.table-context-panel .table-context-styles label {
                    display: flex;
                    align-items: center; gap: 8px; margin: 7px 0;
                }
                .table-context-styles select { width: 96px; max-width: 96px; margin-left: auto; }
                .table-context-styles input[type='color'] { margin-left: auto; flex: 0 0 34px; }
                .table-context-styles input[type='color'] + select { margin-left: 0; }
                .table-context-styles input[type='color'] + button { width: 54px; flex: 0 0 54px; }
                .table-context-panel > strong { display: block; padding: 2px 8px 6px; color: #334155; }
                .table-context-panel { scrollbar-width: thin; }
                .table-context-tools button:focus-visible, .table-context-styles summary:focus-visible { outline: 2px solid #38bdf8; outline-offset: 2px; }
                .table-style-controls select,
                .table-style-controls button {
                    min-height: 28px;
                    border: 1px solid #cbd5e1;
                    border-radius: 0.375rem;
                    background: #fff;
                    padding: 0.2rem 0.45rem;
                    color: #334155;
                }
                .table-style-controls button:hover {
                    background: #f1f5f9;
                }
                .table-style-controls input[type='color'] {
                    width: 34px;
                    height: 28px;
                    cursor: pointer;
                    border: 1px solid #cbd5e1;
                    border-radius: 0.375rem;
                    background: #fff;
                    padding: 2px;
                }
				.ql-toolbar input[type='color'][class^='ql-custom-'] {
					position: absolute;
					width: 1px;
					height: 1px;
					opacity: 0;
					pointer-events: none;
				}
				.ql-snow .ql-color-picker .ql-picker-options .ql-custom-color-trigger {
					position: relative;
					float: left;
					clear: both;
					display: flex;
					align-items: center;
					width: calc(100% - 4px);
					height: 28px;
					margin: 5px 2px 2px;
					border: 1px solid #cbd5e1;
					border-radius: 4px;
					background: #f8fafc;
					padding: 0 5px 0 27px;
					color: #334155;
					font-size: 10px;
					font-weight: 600;
					line-height: 1;
					text-align: left;
					white-space: nowrap;
				}
				.ql-snow .ql-color-picker .ql-picker-options .ql-custom-color-trigger::before {
					content: '';
					position: absolute;
					left: 6px;
					top: 5px;
					width: 16px;
					height: 16px;
					border: 1px solid #64748b;
					border-radius: 3px;
					background: conic-gradient(#ef4444, #facc15, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444);
				}
				.ql-snow .ql-color-picker .ql-picker-options .ql-custom-color-trigger:hover,
				.ql-snow .ql-color-picker .ql-picker-options .ql-custom-color-trigger:focus-visible {
					background: #e0f2fe;
					border-color: #38bdf8;
					outline: 2px solid #0ea5e9;
					outline-offset: 1px;
				}
                .ql-editor.ql-table-column-resize,
                .ql-editor.ql-table-column-resize * {
                    cursor: col-resize !important;
                }
                .ql-editor.ql-table-row-resize,
                .ql-editor.ql-table-row-resize * {
                    cursor: row-resize !important;
                }
                .ql-editor span[class^='ql-image-align-'],
                .ql-editor span[class*=' ql-image-align-'] {
                    display: inline-block;
                    vertical-align: top;
                    width: var(--resize-width, fit-content);
                    max-width: 100%;
                }
                .ql-editor span[class^='ql-image-align-'] > img,
                .ql-editor span[class*=' ql-image-align-'] > img {
                    display: block;
                    width: 100%;
                    max-width: 100%;
                    height: auto;
                }
                .ql-editor .ql-image-align-left,
                .ql-editor [class*=' ql-image-align-left'] {
                    margin: var(--blot-align-left-margin);
                    float: left;
                }
                .ql-editor .ql-image-align-center,
                .ql-editor [class*=' ql-image-align-center'] {
                    display: block;
                    margin: var(--blot-align-center-margin);
                    float: none;
                }
                .ql-editor .ql-image-align-right,
                .ql-editor [class*=' ql-image-align-right'] {
                    margin: var(--blot-align-right-margin);
                    float: right;
                }

                /* Fallback selectors used by blot-formatter metadata. */
                .ql-editor span[data-blot-align='left'] {
                    display: inline-block;
                    vertical-align: top;
                    width: var(--resize-width, fit-content);
                    margin: var(--blot-align-left-margin);
                    float: left;
                }
                .ql-editor span[data-blot-align='center'] {
                    display: block;
                    width: var(--resize-width, fit-content);
                    margin: var(--blot-align-center-margin);
                    float: none;
                }
                .ql-editor span[data-blot-align='right'] {
                    display: inline-block;
                    vertical-align: top;
                    width: var(--resize-width, fit-content);
                    margin: var(--blot-align-right-margin);
                    float: right;
                }
            `}
        </style>
    );
}
