import { Monitor, Smartphone, Tablet } from 'lucide-react';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import { hasContent } from '../utils/contentVisibility';

const COLUMN_DEVICES = [
    { key: 'columnsDesktop', label: 'Desktop', icon: Monitor, fallback: 3, options: [2, 3, 4] },
    { key: 'columnsTablet', label: 'Tablet', icon: Tablet, fallback: 2, options: [1, 2, 3] },
    { key: 'columnsMobile', label: 'Mobile', icon: Smartphone, fallback: 1, options: [1, 2] },
];

const ALIGNMENTS = [
    { value: 'left', label: 'Left' },
    { value: 'center', label: 'Center' },
    { value: 'right', label: 'Right' },
];

/**
 * Style tab, grouped in the order the page reads. The full archive page (search + sidebar) and the small
 * card row use different parts of the widget. Card columns are stored here; older pages that saved them in the
 * content are still read as a fallback by the renderers.
 */
export default function BlogArchiveStyle({ settings = {}, content = {}, onChange }) {
    const blogArchive = settings.blogArchive || {};
    const update = (key, value) => onChange('blogArchive', { ...blogArchive, [key]: value });
    const archive = content.showFilters !== false;

    const columns = (
        <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Cards per row</p>
            <p className="mb-2 text-[11px] text-slate-400">Choose how many article cards sit side by side on each screen size.</p>
            <div className="grid grid-cols-3 gap-2">
                {COLUMN_DEVICES.map(({ key, label, icon: DeviceIcon, fallback, options }) => (
                    <label key={key} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <span className="flex items-center justify-center gap-1 text-[11px] font-medium text-slate-600">
                            <DeviceIcon size={13} aria-hidden="true" />
                            {label}
                        </span>
                        <select
                            value={blogArchive[key] ?? content[key] ?? fallback}
                            onChange={(event) => update(key, Number(event.target.value))}
                            className="mt-2 w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-center text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                            aria-label={`${label} columns`}
                        >
                            {options.map((value) => <option key={value} value={value}>{value} cols</option>)}
                        </select>
                    </label>
                ))}
            </div>
        </div>
    );

    if (archive) {
        return (
            <div className="space-y-2">
                <GroupHeader id="blog_archive_search" title="1. Search Box" defaultOpen>
                    <RangeControl label="Corner Radius" value={Number(blogArchive.searchRadius ?? 100)} min={0} max={60} suffix="px" onChange={(value) => update('searchRadius', value)} />
                    <ColorControl label="Border Color" value={blogArchive.searchBorderColor || '#E8E8E8'} onChange={(value) => update('searchBorderColor', value)} defaultColor="#E8E8E8" />
                </GroupHeader>

                <GroupHeader id="blog_archive_posts" title="2. Article Cards" defaultOpen>
                    <RangeControl label="Space Between Cards" value={Number(blogArchive.cardGap ?? 60)} min={0} max={120} suffix="px" onChange={(value) => update('cardGap', value)} />
                    {columns}
                </GroupHeader>

                <GroupHeader id="blog_archive_sidebar" title="3. Sidebar" defaultOpen>
                    <RangeControl label="Heading Size" value={Number(blogArchive.sidebarTitleSize ?? 28)} min={16} max={44} suffix="px" onChange={(value) => update('sidebarTitleSize', value)} />
                    <ColorControl label="Heading Color" value={blogArchive.sidebarTitleColor || '#050505'} onChange={(value) => update('sidebarTitleColor', value)} defaultColor="#050505" />
                    <ColorControl label="Link Color" value={blogArchive.linkColor || '#050505'} onChange={(value) => update('linkColor', value)} defaultColor="#050505" />
                    <ColorControl label="Link Hover Color" value={blogArchive.linkHoverColor || '#0067EE'} onChange={(value) => update('linkHoverColor', value)} defaultColor="#0067EE" />
                </GroupHeader>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <GroupHeader id="blog_archive_heading" title="1. Title & Subtitle" visible={hasContent([content.title, content.subtitle])} defaultOpen>
                <SelectControl label="Alignment" value={blogArchive.headingAlign || 'center'} onChange={(value) => update('headingAlign', value)} options={ALIGNMENTS} />
                <RangeControl visible={hasContent(content.title)} label="Title Size" value={Number(blogArchive.titleSize ?? 36)} min={20} max={72} suffix="px" onChange={(value) => update('titleSize', value)} />
                <RangeControl visible={hasContent(content.subtitle)} label="Subtitle Size" value={Number(blogArchive.subtitleSize ?? 16)} min={11} max={32} suffix="px" onChange={(value) => update('subtitleSize', value)} />
                <ColorControl visible={hasContent(content.title)} label="Title Color" value={blogArchive.titleColor || '#0A1E45'} onChange={(value) => update('titleColor', value)} defaultColor="#0A1E45" />
                <ColorControl visible={hasContent(content.subtitle)} label="Subtitle Color" value={blogArchive.subtitleColor || '#60718A'} onChange={(value) => update('subtitleColor', value)} defaultColor="#60718A" />
            </GroupHeader>

            <GroupHeader id="blog_archive_cards" title="2. Cards Layout" defaultOpen>
                {columns}
                <RangeControl label="Card Gap" value={Number(blogArchive.cardGap ?? 24)} min={0} max={64} suffix="px" onChange={(value) => update('cardGap', value)} />
            </GroupHeader>

            <GroupHeader id="blog_archive_button" title="3. View All Button" visible={hasContent(content.buttonLabel || content.buttonText)} defaultOpen>
                <SelectControl label="Alignment" value={blogArchive.buttonAlignment || 'center'} onChange={(value) => update('buttonAlignment', value)} options={ALIGNMENTS} />
                <RangeControl label="Text Size" value={Number(blogArchive.buttonFontSize ?? 14)} min={11} max={24} suffix="px" onChange={(value) => update('buttonFontSize', value)} />
                <RangeControl label="Corner Radius" value={Number(blogArchive.buttonRadius ?? 12)} min={0} max={40} suffix="px" onChange={(value) => update('buttonRadius', value)} />
                <ColorControl label="Background" value={blogArchive.buttonBgColor || '#007BFF'} onChange={(value) => update('buttonBgColor', value)} defaultColor="#007BFF" />
                <ColorControl label="Hover Background" value={blogArchive.buttonHoverBgColor || '#0067D6'} onChange={(value) => update('buttonHoverBgColor', value)} defaultColor="#0067D6" />
                <ColorControl label="Text Color" value={blogArchive.buttonTextColor || '#ffffff'} onChange={(value) => update('buttonTextColor', value)} defaultColor="#ffffff" />
            </GroupHeader>
        </div>
    );
}
