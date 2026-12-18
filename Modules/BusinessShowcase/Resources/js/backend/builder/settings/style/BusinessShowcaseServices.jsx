import BusinessShowcaseCollectionStyleSettings from '../../../components/BusinessShowcaseCollectionStyleSettings';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';

const inputClass = 'w-full rounded border border-gray-200 px-3 py-2 text-sm';

export default function BusinessShowcaseServices({ settings = {}, onChange, ...props }) {
    return <>
        <GroupHeader title="Card Design">
            <label className="block">
                <span className="mb-1 block text-xs font-semibold text-gray-600">Layout</span>
                <select className={inputClass} value={['classic', 'industry'].includes(settings.cardDesign) ? settings.cardDesign : 'solution'} onChange={(event) => onChange('cardDesign', event.target.value)}>
                    <option value="solution">Solution cards</option>
                    <option value="industry">Industry process cards</option>
                    <option value="classic">Classic cards</option>
                </select>
                <small className="mt-1 block text-[11px] leading-4 text-gray-400">Solution cards use technical details. Industry cards use Key Activities and Deliverables.</small>
            </label>
        </GroupHeader>
        <BusinessShowcaseCollectionStyleSettings {...props} settings={settings} onChange={onChange} displayModeControl maxColumnsByDevice={{ desktop: 8, tablet: 4, mobile: 2 }} defaults={{ desktop: 3, tablet: 2, mobile: 2 }} titleDefaults={{ desktop: 16, tablet: 15, mobile: 14 }} displayOptions={[
        { key: 'showDescription', label: 'Show description', defaultValue: true },
        { key: 'showNumber', label: 'Show item number', defaultValue: true },
    ]} />
    </>;
}
