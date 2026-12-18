import BusinessShowcaseCollectionContentSettings, { Field, inputClass } from '../../../components/BusinessShowcaseCollectionContentSettings';

export default function BusinessShowcaseClients(props) {
    const content = props.section?.content || {};
    const sourceFields = <Field label="Relationship" help="Choose whether to show both types or only one.">
        <select className={inputClass} value={content.relationship || 'all'} onChange={(event) => props.handleContentChange('relationship', event.target.value)}>
            <option value="all">Clients and partners</option>
            <option value="client">Clients only</option>
            <option value="partner">Partners only</option>
        </select>
    </Field>;

    return <BusinessShowcaseCollectionContentSettings {...props} itemLabel="clients / partners" max={24} sourceFields={sourceFields} />;
}
