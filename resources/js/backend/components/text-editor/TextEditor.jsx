import Quill from 'quill';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import api from '@backend/api/axios';
import { toastNotify } from '@backend/utils/toast';

import SizePickerStyles from './components/SizePickerStyles';
import TablePicker from './components/TablePicker';
import TableStyleControls from './components/TableStyleControls';
import UploadProgressBar from './components/UploadProgress';
import { EDITOR_FORMATS } from './constants/formats';
import { TOOLBAR_OPTIONS } from './constants/toolbar';
import { ensureToolbarIcons, registerEditorAttributors, registerEditorModules } from './modules/registerModules';
import { EMPTY_HTML, normalizeHtml, sanitizeHtml } from './utils/html';
import {
	applyEditorImageDefaults,
	editorHtmlForStorage,
	removeDataUriImages,
	resolveImageUrl,
} from './utils/images';
import { enableTableResizing, pasteHtmlWithTableDimensions } from './utils/tableResize';
import 'quill/dist/quill.snow.css';
import '@enzedonline/quill-blot-formatter2/dist/css/quill-blot-formatter2.css';
import 'quill-table-ui/dist/index.css';

const MediaManagerModal = lazy(() => import('@backend/modal/media/MediaManagerModal'));
const Delta = Quill.import('delta');

export default function TextEditor({ handleContentChange, content='', MediaPicker = MediaManagerModal, uploadMedia }) {
	const html = useMemo(() => normalizeHtml(sanitizeHtml(content || '')), [content]);
	const [isMediaManagerModalOpen, setIsMediaManagerModalOpen] = useState(false);
	const [uploadProgress, setUploadProgress] = useState({ active: false, percent: 0, label: '' });
	const [tablePicker, setTablePicker] = useState({ open: false, rows: 0, cols: 0, top: 0, left: 0 });
	const [tableStyle, setTableStyle] = useState({ visible: false, scope: 'cell' });
	const [isFullscreen, setIsFullscreen] = useState(false);
	const [contentStats, setContentStats] = useState({ words: 0, characters: 0 });
	const editorRef = useRef(null);
	const tablePickerRef = useRef(null);
	const quillRef = useRef(null);
	const pendingRangeRef = useRef(null);
	const pendingTableRangeRef = useRef(null);
	const commitTimerRef = useRef(null);
	const syncingRef = useRef(false);
	const lastPushedHtmlRef = useRef('');
	const onChangeRef = useRef(handleContentChange);
	const uploadMediaRef = useRef(uploadMedia);
	const isUploadingRef = useRef(false);
	const activeTableCellRef = useRef(null);
	const activeTableRangeRef = useRef(null);
	const pushHtmlRef = useRef(null);
	const initialHtmlRef = useRef(html);

	useEffect(() => {
		onChangeRef.current = handleContentChange;
	}, [handleContentChange]);
	useEffect(() => { uploadMediaRef.current = uploadMedia; }, [uploadMedia]);

	useEffect(() => {
		const editorShell = editorRef.current?.parentElement;
		editorShell?.classList.toggle('is-fullscreen', isFullscreen);
		if (!isFullscreen) return undefined;
		const previousOverflow = document.body.style.overflow;
		document.body.classList.add('text-editor-fullscreen-active');
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = previousOverflow;
			document.body.classList.remove('text-editor-fullscreen-active');
			editorShell?.classList.remove('is-fullscreen');
		};
	}, [isFullscreen]);

	useEffect(() => {
		if (!tablePicker.open) return;

		const handleClickOutside = (event) => {
			if (!tablePickerRef.current) return;
			if (tablePickerRef.current.contains(event.target)) return;
			setTablePicker({ open: false, rows: 0, cols: 0, top: 0, left: 0 });
		};

		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	}, [tablePicker.open]);

	const insertTable = (rows, cols) => {
		const quill = quillRef.current;
		if (!quill) return;

		const tableModule = quill.getModule('table');
		if (!tableModule || typeof tableModule.insertTable !== 'function') {
			toastNotify.error('Table module is not available');
			return;
		}

		const targetRange = pendingTableRangeRef.current || quill.getSelection(true);
		if (targetRange) {
			quill.setSelection(targetRange.index, targetRange.length || 0, 'silent');
		}

		tableModule.insertTable(rows, cols);
		pendingTableRangeRef.current = null;
		setTablePicker({ open: false, rows: 0, cols: 0, top: 0, left: 0 });
	};

	const applyTableStyle = (property, value) => {
		const cell = activeTableCellRef.current;
		const table = cell?.closest('table');
		if (!cell || !table) return;

		const row = cell.parentElement;
		const columnIndex = cell.cellIndex;
		let targets = [cell];
		if (tableStyle.scope === 'row') targets = Array.from(row.cells);
		if (tableStyle.scope === 'column') {
			targets = Array.from(table.rows).map((item) => item.cells[columnIndex]).filter(Boolean);
		}
		if (tableStyle.scope === 'table') {
			targets = Array.from(table.rows).flatMap((item) => Array.from(item.cells));
		}

		targets.forEach((target) => {
			target.style[property] = value;
			if (property === 'borderColor' && !target.style.borderStyle) {
				target.style.borderStyle = 'solid';
			}
			if (property === 'borderWidth') {
				target.style.borderStyle = value === '0px' ? 'none' : 'solid';
			}
		});
		pushHtmlRef.current?.();
	};

	const runTableAction = (action) => {
		const quill = quillRef.current;
		const tableModule = quill?.getModule('table');
		const range = activeTableRangeRef.current;
		if (!quill || !tableModule || !range || typeof tableModule[action] !== 'function') return;

		quill.setSelection(range.index, range.length || 0, 'silent');
		tableModule[action]();
		window.requestAnimationFrame(() => {
			const nextRange = quill.getSelection();
			const [line] = nextRange ? quill.getLine(nextRange.index) : [];
			const cell = line?.domNode?.closest?.('td, th') || null;
			activeTableRangeRef.current = nextRange;
			activeTableCellRef.current = cell;
			setTableStyle((current) => ({ ...current, visible: Boolean(cell) }));
			pushHtmlRef.current?.();
		});
	};

	useEffect(() => {
		if (!editorRef.current || quillRef.current) return;

		registerEditorModules(Quill);
		registerEditorAttributors(Quill);
		ensureToolbarIcons(Quill);

		let quill;
		const applyBackgroundColor = (value) => {
			const range = quill.getSelection(true);
			const [line] = range ? quill.getLine(range.index) : [];
			const cell = line?.domNode?.closest?.('td, th') || null;

			if (!cell) {
				quill.format('background', value || false, 'user');
				return;
			}

			cell.style.backgroundColor = value || '';
			activeTableCellRef.current = cell;
			setTableStyle((current) => ({ ...current, visible: true }));
			window.setTimeout(() => pushHtmlRef.current?.(), 0);
		};

		quill = new Quill(editorRef.current, {
			theme: 'snow',
			formats: EDITOR_FORMATS,
			modules: {
				table: true,
				clipboard: {
					matchers: [
						// Keep saved cell line breaks as embeds, not table-cell delimiters.
						['br.ql-soft-break', () => new Delta().insert({ softBreak: true })],
					],
				},
				keyboard: {
					bindings: {
						'table enter': {
							key: 'Enter',
							shiftKey: null,
							handler(range, context) {
								const cell = context.line?.domNode?.closest?.('td, th');
								if (!cell || range.length > context.line.length() - 1 - context.offset) return true;

								const atEnd = context.offset + range.length >= context.line.length() - 1;
								if (range.length) this.quill.deleteText(range.index, range.length, 'user');
								this.quill.insertEmbed(range.index, 'softBreak', true, 'user');
								if (atEnd) this.quill.insertEmbed(range.index + 1, 'softBreak', true, 'user');
								this.quill.setSelection(range.index + 1, 0, 'silent');
								return false;
							},
						},
					},
				},
				toolbar: {
					container: TOOLBAR_OPTIONS,
					handlers: {
						undo: () => quill.history.undo(),
						redo: () => quill.history.redo(),
						divider: () => {
							const range = quill.getSelection(true);
							if (!range) return;
							quill.insertEmbed(range.index, 'divider', true, 'user');
							quill.setSelection(range.index + 1, 0, 'silent');
						},
						fullscreen: () => setIsFullscreen((current) => !current),
						background: applyBackgroundColor,
						image: () => {
							pendingRangeRef.current = quill.getSelection(true);
							setIsMediaManagerModalOpen(true);
						},
						table: () => {
							pendingTableRangeRef.current = quill.getSelection(true);

							const toolbar = quill.getModule('toolbar');
							const tableButton = toolbar?.container?.querySelector('.ql-table');
							const rect = tableButton?.getBoundingClientRect?.();

							setTablePicker({
								open: true,
								rows: 0,
								cols: 0,
								top: rect ? rect.bottom + 8 : 120,
								left: rect ? Math.max(12, rect.left - 8) : 20,
							});
						},
					},
				},
				blotFormatter2: {
					image: {
						registerImageTitleBlot: true,
						allowAltTitleEdit: true,
					},
					align: {
						allowAligning: true,
					},
					resize: {
						allowResizing: true,
					},
				},
				history: {
					delay: 1000,
					maxStack: 100,
					userOnly: true,
				},
			},
			placeholder: 'Start writing your content...',
		});

		quill.clipboard.addMatcher(Node.ELEMENT_NODE, (_node, delta) => {
			delta.ops = delta.ops.map((op) => {
				if (op.attributes) {
					delete op.attributes.style;
				}
				return op;
			});
			return delta;
		});

		applyEditorImageDefaults(quill);
		quill.root.style.minHeight = '180px';

		const toolbarTitles = [
			['.ql-undo', 'Undo'],
			['.ql-redo', 'Redo'],
			['.ql-header', 'Heading style'],
			['.ql-size', 'Font size'],
			['.ql-bold', 'Bold'],
			['.ql-italic', 'Italic'],
			['.ql-underline', 'Underline'],
			['.ql-strike', 'Strikethrough'],
			['.ql-color', 'Text color'],
			['.ql-background', 'Background color'],
			['.ql-script[value=sub]', 'Subscript'],
			['.ql-script[value=super]', 'Superscript'],
			['.ql-blockquote', 'Blockquote'],
			['.ql-code-block', 'Code block'],
			['.ql-divider', 'Insert divider'],
			['.ql-table', 'Insert table'],
			['.ql-list[value=ordered]', 'Numbered list'],
			['.ql-list[value=bullet]', 'Bulleted list'],
			['.ql-indent[value="-1"]', 'Decrease indent'],
			['.ql-indent[value="+1"]', 'Increase indent'],
			['.ql-align', 'Text alignment'],
			['.ql-direction', 'Text direction'],
			['.ql-link', 'Insert link'],
			['.ql-image', 'Insert image'],
			['.ql-video', 'Insert video'],
			['.ql-clean', 'Clear formatting'],
			['.ql-fullscreen', 'Toggle fullscreen'],
		];
		const toolbarContainer = quill.getModule('toolbar')?.container;
		toolbarTitles.forEach(([selector, title]) => {
			toolbarContainer?.querySelector(selector)?.setAttribute('title', title);
		});
		const removeCustomColorPickers = [
			mountCustomColorPicker(toolbarContainer, quill, 'color', '#111827', (value) => {
				quill.format('color', value, 'user');
			}),
			mountCustomColorPicker(toolbarContainer, quill, 'background', '#fef08a', applyBackgroundColor),
		];

		if (initialHtmlRef.current) {
			pasteHtmlWithTableDimensions(quill, initialHtmlRef.current);
			applyEditorImageDefaults(quill);
		}

		const uploadImageFile = async (file, onProgress = null) => {
			if (!file || !String(file.type || '').startsWith('image/')) return '';
			if (uploadMediaRef.current) {
				const uploaded = await uploadMediaRef.current(file, 'image');
				return resolveImageUrl(uploaded);
			}

			const formData = new FormData();
			formData.append('files[]', file);

			const response = await api.post('/media', formData, {
				headers: { 'Content-Type': 'multipart/form-data' },
				onUploadProgress: (event) => {
					if (!onProgress || !event?.total) return;
					onProgress(Math.round((event.loaded / event.total) * 100));
				},
			});

			const uploaded = response?.data?.[0]?.image || response?.data?.image || response?.data;
			return resolveImageUrl(uploaded);
		};

		const insertUploadedImages = async (files) => {
			const imageFiles = Array.from(files || []).filter((file) => String(file?.type || '').startsWith('image/'));
			if (imageFiles.length === 0) return;

			if (isUploadingRef.current) {
				toastNotify.info('Please wait, image upload is in progress.');
				return;
			}

			isUploadingRef.current = true;
			setUploadProgress({
				active: true,
				percent: 0,
				label: imageFiles.length > 1 ? `Uploading ${imageFiles.length} images...` : 'Uploading image...',
			});

			try {
				let index = quill.getSelection(true)?.index ?? quill.getLength();
				const total = imageFiles.length;

				for (let i = 0; i < imageFiles.length; i += 1) {
					const file = imageFiles[i];
					const imageUrl = await uploadImageFile(file, (filePercent) => {
						const overall = Math.min(100, Math.round(((i + (filePercent / 100)) / total) * 100));
						setUploadProgress({
							active: true,
							percent: overall,
							label: total > 1 ? `Uploading ${i + 1}/${total}...` : 'Uploading image...',
						});
					});
					if (!imageUrl) continue;

					quill.insertEmbed(index, 'image', imageUrl, 'user');
					quill.insertText(index + 1, ' ', 'user');
					index += 2;
				}

				removeDataUriImages(quill, Quill);
				applyEditorImageDefaults(quill);
				quill.setSelection(index, 0, 'silent');
			} catch (error) {
				toastNotify.error(error?.response?.data?.message || 'Image upload failed');
			} finally {
				isUploadingRef.current = false;
				setUploadProgress({ active: false, percent: 0, label: '' });
			}
		};

		const updateStats = () => {
			const text = quill.getText().replace(/\s+/g, ' ').trim();
			const nextStats = {
				words: text ? text.split(' ').length : 0,
				characters: text.length,
			};
			setContentStats((current) => (
				current.words === nextStats.words && current.characters === nextStats.characters
					? current
					: nextStats
			));
		};

		const pushHtml = () => {
			const nextHtml = normalizeHtml(sanitizeHtml(editorHtmlForStorage(quill)));
			updateStats();
			if (nextHtml === lastPushedHtmlRef.current) return;
			lastPushedHtmlRef.current = nextHtml;
			onChangeRef.current('html', nextHtml);
		};
		pushHtmlRef.current = pushHtml;
		updateStats();

		const schedulePush = () => {
			if (commitTimerRef.current) {
				clearTimeout(commitTimerRef.current);
			}

			commitTimerRef.current = setTimeout(() => {
				commitTimerRef.current = null;
				pushHtml();
			}, 180);
		};

		const disableTableResizing = enableTableResizing(quill.root, pushHtml);

		const handleChange = (delta, _oldDelta, source) => {
			if (syncingRef.current || source === 'silent') return;
			if (delta.ops?.some((operation) => operation.insert?.image)) {
				applyEditorImageDefaults(quill);
			}
			schedulePush();
		};

		const handleSelectionChange = (range) => {
			if (!range) {
				if (commitTimerRef.current) {
					clearTimeout(commitTimerRef.current);
					commitTimerRef.current = null;
					pushHtml();
				}
				return;
			}
			const [line] = quill.getLine(range.index);
			const cell = line?.domNode?.closest?.('td, th') || null;
			activeTableRangeRef.current = cell ? range : null;
			activeTableCellRef.current = cell;
			setTableStyle((current) => ({ ...current, visible: Boolean(cell) }));
		};

		let pointerStartedInEditor = false;
		const handlePointerDown = () => { pointerStartedInEditor = true; };
		const handlePointerUp = () => {
			if (!pointerStartedInEditor) return;
			pointerStartedInEditor = false;
			if (!syncingRef.current) schedulePush();
		};
		const flushBeforeSubmit = () => {
			if (!commitTimerRef.current) return;
			clearTimeout(commitTimerRef.current);
			commitTimerRef.current = null;
			pushHtml();
		};
		const form = quill.root.closest('form');
		form?.addEventListener('submit', flushBeforeSubmit, true);

		const handleDragOver = (event) => {
			if (event.dataTransfer?.types?.includes('Files')) {
				event.preventDefault();
			}
		};

		const handleDrop = async (event) => {
			const files = event.dataTransfer?.files;
			if (!files || files.length === 0) return;

			event.preventDefault();
			event.stopPropagation();
			if (event.stopImmediatePropagation) event.stopImmediatePropagation();
			quill.focus();
			await insertUploadedImages(files);
		};

		const handlePaste = async (event) => {
			const files = event.clipboardData?.files;
			if (!files || files.length === 0) return;

			const hasImage = Array.from(files).some((file) => String(file?.type || '').startsWith('image/'));
			if (!hasImage) return;

			event.preventDefault();
			event.stopPropagation();
			if (event.stopImmediatePropagation) event.stopImmediatePropagation();
			quill.focus();
			await insertUploadedImages(files);
		};

		quill.on('text-change', handleChange);
		quill.on('selection-change', handleSelectionChange);
		quill.root.addEventListener('pointerdown', handlePointerDown);
		document.addEventListener('pointerup', handlePointerUp);
		document.addEventListener('pointercancel', handlePointerUp);
		quill.root.addEventListener('dragover', handleDragOver, true);
		quill.root.addEventListener('drop', handleDrop, true);
		quill.root.addEventListener('paste', handlePaste, true);
		quillRef.current = quill;

		return () => {
			form?.removeEventListener('submit', flushBeforeSubmit, true);
			quill.off('text-change', handleChange);
			quill.off('selection-change', handleSelectionChange);
			quill.root.removeEventListener('pointerdown', handlePointerDown);
			document.removeEventListener('pointerup', handlePointerUp);
			document.removeEventListener('pointercancel', handlePointerUp);
			quill.root.removeEventListener('dragover', handleDragOver, true);
			quill.root.removeEventListener('drop', handleDrop, true);
			quill.root.removeEventListener('paste', handlePaste, true);
			removeCustomColorPickers.forEach((remove) => remove());
			disableTableResizing();

			if (commitTimerRef.current) {
				clearTimeout(commitTimerRef.current);
				commitTimerRef.current = null;
			}

			quillRef.current = null;
			activeTableCellRef.current = null;
			activeTableRangeRef.current = null;
			pushHtmlRef.current = null;
		};
	}, []);

	useEffect(() => {
		const quill = quillRef.current;
		if (!quill) return;

		const currentHtml = normalizeHtml(sanitizeHtml(editorHtmlForStorage(quill)));
		if (html === lastPushedHtmlRef.current || currentHtml === html) return;

		syncingRef.current = true;
		pasteHtmlWithTableDimensions(quill, html || EMPTY_HTML);
		applyEditorImageDefaults(quill);
		syncingRef.current = false;
	}, [html]);

	return (
		<>
			<SizePickerStyles />

			<UploadProgressBar uploadProgress={uploadProgress} />

			<TablePicker
				tablePicker={tablePicker}
				tablePickerRef={tablePickerRef}
				setTablePicker={setTablePicker}
				insertTable={insertTable}
			/>

			<div className="text-editor-shell">
				<div ref={editorRef} />
			</div>
			<div className='flex justify-end gap-3 px-1 pt-1 text-[11px] text-slate-400' aria-live='polite'>
				<span>{contentStats.words} words</span>
				<span>{contentStats.characters} characters</span>
			</div>

			<TableStyleControls
				activeCell={activeTableCellRef.current}
				visible={tableStyle.visible}
				scope={tableStyle.scope}
				setScope={(scope) => setTableStyle((current) => ({ ...current, scope }))}
				onAction={runTableAction}
				onApply={applyTableStyle}
				onClear={(property) => applyTableStyle(property, '')}
			/>

			{isMediaManagerModalOpen && <Suspense fallback={null}><MediaPicker
				isOpen={isMediaManagerModalOpen}
				onClose={() => setIsMediaManagerModalOpen(false)}
				onSelect={(selected) => {
					const quill = quillRef.current;
					if (!quill) {
						setIsMediaManagerModalOpen(false);
						return;
					}

					const imageUrl = resolveImageUrl(selected);
					if (!imageUrl) {
						setIsMediaManagerModalOpen(false);
						return;
					}

					const range = pendingRangeRef.current || quill.getSelection(true) || { index: quill.getLength(), length: 0 };
					quill.insertEmbed(range.index, 'image', imageUrl, 'user');
					quill.insertText(range.index + 1, ' ', 'user');
					applyEditorImageDefaults(quill);
					quill.setSelection(range.index + 2, 0, 'silent');
					pendingRangeRef.current = null;
					setIsMediaManagerModalOpen(false);
				}}
				multiSelect={false}
				multiUpload={false}
			/></Suspense>}
		</>
	);
}

function mountCustomColorPicker(toolbar, quill, format, defaultValue, onApply) {
	const picker = toolbar?.querySelector(`.ql-${format}.ql-picker`);
	const options = picker?.querySelector('.ql-picker-options');
	if (!picker || !options) return () => {};

	const input = document.createElement('input');
	input.type = 'color';
	input.value = defaultValue;
	input.className = `ql-custom-${format}`;
	input.title = format === 'color' ? 'Custom text color' : 'Custom background color';
	input.setAttribute('aria-label', input.title);
	input.tabIndex = -1;

	const trigger = document.createElement('button');
	trigger.type = 'button';
	trigger.className = 'ql-custom-color-trigger';
	trigger.title = input.title;
	trigger.textContent = 'More colors\u2026';
	trigger.setAttribute('aria-label', input.title);

	let savedRange = null;
	const rememberSelection = () => {
		savedRange = quill.getSelection();
	};
	const openPicker = (event) => {
		event.preventDefault();
		event.stopPropagation();
		picker.classList.remove('ql-expanded');
		picker.querySelector('.ql-picker-label')?.setAttribute('aria-expanded', 'false');
		input.click();
	};
	const applyColor = (event) => {
		if (savedRange) {
			quill.setSelection(savedRange.index, savedRange.length, 'silent');
		}
		onApply(event.target.value);
	};

	trigger.addEventListener('pointerdown', rememberSelection);
	trigger.addEventListener('click', openPicker);
	input.addEventListener('input', applyColor);
	options.appendChild(trigger);
	picker.appendChild(input);

	return () => {
		trigger.removeEventListener('pointerdown', rememberSelection);
		trigger.removeEventListener('click', openPicker);
		input.removeEventListener('input', applyColor);
		trigger.remove();
		input.remove();
	};
}
