import BlotFormatter, {
    createIframeAlignAttributor,
    createImageAlignAttributor,
} from '@enzedonline/quill-blot-formatter2';
import * as QuillTableUI from 'quill-table-ui';

import { SIZE_WHITELIST } from '../constants/formats';

let blotFormatterRegistered = false;
let tableUiRegistered = false;
let softBreakRegistered = false;
let dividerRegistered = false;
let mediaAlignAttributorsRegistered = false;

export const registerEditorModules = (Quill) => {
    if (!mediaAlignAttributorsRegistered) {
        const ImageAlign = createImageAlignAttributor(Quill);
        const IframeAlign = createIframeAlignAttributor(Quill);
        const imageAlign = new ImageAlign();
        const iframeAlign = new IframeAlign();

        Quill.register({
            'formats/imageAlign': imageAlign,
            'attributors/class/imageAlign': imageAlign,
            'formats/iframeAlign': iframeAlign,
            'attributors/class/iframeAlign': iframeAlign,
        }, true);
        mediaAlignAttributorsRegistered = true;
    }
    if (!dividerRegistered) {
        const BlockEmbed = Quill.import('blots/block/embed');

        class Divider extends BlockEmbed {}
        Divider.blotName = 'divider';
        Divider.tagName = 'HR';

        Quill.register(Divider, true);
        dividerRegistered = true;
    }

    if (!softBreakRegistered) {
        const { EmbedBlot: Embed } = Quill.import('parchment');

        class SoftBreak extends Embed {}
        SoftBreak.blotName = 'softBreak';
        SoftBreak.tagName = 'BR';
        SoftBreak.className = 'ql-soft-break';

        Quill.register(SoftBreak, true);
        softBreakRegistered = true;
    }

    if (!blotFormatterRegistered) {
        Quill.register('modules/blotFormatter2', BlotFormatter);
        blotFormatterRegistered = true;
    }

    if (!tableUiRegistered) {
        Quill.register({ 'modules/tableUI': QuillTableUI.default || QuillTableUI }, true);
        tableUiRegistered = true;
    }
};

export const registerEditorAttributors = (Quill) => {
    const SizeStyle = Quill.import('attributors/style/size');
    SizeStyle.whitelist = SIZE_WHITELIST;
    Quill.register(SizeStyle, true);
};

export const ensureToolbarIcons = (Quill) => {
    const icons = Quill.import('ui/icons');
    icons.undo ||= '<svg viewBox=\'0 0 18 18\'><polyline class=\'ql-stroke\' points=\'7 4 3 8 7 12\'/><path class=\'ql-stroke\' d=\'M4 8h6a4 4 0 0 1 4 4\'/></svg>';
    icons.redo ||= '<svg viewBox=\'0 0 18 18\'><polyline class=\'ql-stroke\' points=\'11 4 15 8 11 12\'/><path class=\'ql-stroke\' d=\'M14 8H8a4 4 0 0 0-4 4\'/></svg>';
    icons.divider ||= '<svg viewBox=\'0 0 18 18\'><line class=\'ql-stroke\' x1=\'2\' x2=\'16\' y1=\'9\' y2=\'9\'/></svg>';
    icons.fullscreen ||= '<svg viewBox=\'0 0 18 18\'><path class=\'ql-stroke\' d=\'M2 7V2h5M11 2h5v5M16 11v5h-5M7 16H2v-5\'/></svg>';
    if (!icons.table) {
        icons.table = '<svg viewBox="0 0 18 18"><rect class="ql-stroke" height="12" width="12" x="3" y="3"></rect><line class="ql-stroke" x1="3" x2="15" y1="7" y2="7"></line><line class="ql-stroke" x1="3" x2="15" y1="11" y2="11"></line><line class="ql-stroke" x1="7" x2="7" y1="3" y2="15"></line><line class="ql-stroke" x1="11" x2="11" y1="3" y2="15"></line></svg>';
    }
};
