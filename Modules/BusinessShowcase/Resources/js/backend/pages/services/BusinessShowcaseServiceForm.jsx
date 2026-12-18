import BusinessShowcaseEntryForm from "../../components/BusinessShowcaseEntryForm";

const textareaClass = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cPrimary500 dark:border-cDarkCharcoal dark:bg-cDarkView";

const renderSolutionDetails = ({ form, set, error, inputClass }) => {
    const extraData = form.extra_data || {};
    const setDetail = (key, value) => set("extra_data", { ...extraData, [key]: value });

    return <div className="grid gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-cDarkCharcoal dark:bg-slate-900/20">
        <div className="text-sm font-semibold text-slate-800 dark:text-white">Solution Card Details</div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Industry Card Icon
            <select className={inputClass} value={extraData.industry_icon || ""} onChange={(event) => setDetail("industry_icon", event.target.value)}>
                <option value="">Automatic by card position</option>
                <option value="consultation">Consultation</option>
                <option value="design">Design / Planning</option>
                <option value="equipment">Equipment</option>
                <option value="manufacturing">Manufacturing</option>
                <option value="installation">Installation</option>
                <option value="commissioning">Commissioning</option>
                <option value="training">Training</option>
                <option value="support">After-sales Support</option>
            </select>
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Temperature
            <input className={inputClass} value={extraData.temperature || ""} placeholder="e.g. +2°C to +8°C" onChange={(event) => setDetail("temperature", event.target.value)} />
            {error("extra_data.temperature") ? <span className="mt-1 block text-xs text-red-600">{error("extra_data.temperature")}</span> : null}
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Function
            <textarea rows="2" className={textareaClass} value={extraData.function || ""} placeholder="What this solution does" onChange={(event) => setDetail("function", event.target.value)} />
            {error("extra_data.function") ? <span className="mt-1 block text-xs text-red-600">{error("extra_data.function")}</span> : null}
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Suitable For
            <textarea rows="2" className={textareaClass} value={extraData.suitable_for || ""} placeholder="Products, industries or use cases" onChange={(event) => setDetail("suitable_for", event.target.value)} />
            {error("extra_data.suitable_for") ? <span className="mt-1 block text-xs text-red-600">{error("extra_data.suitable_for")}</span> : null}
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Key Activities
            <textarea rows="4" className={textareaClass} value={extraData.key_activities || ""} placeholder={"One activity per line\nSite survey\nSystem installation"} onChange={(event) => setDetail("key_activities", event.target.value)} />
            {error("extra_data.key_activities") ? <span className="mt-1 block text-xs text-red-600">{error("extra_data.key_activities")}</span> : null}
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Deliverables
            <textarea rows="3" className={textareaClass} value={extraData.deliverables || ""} placeholder={"One deliverable per line\nInstallation report\nOperator guide"} onChange={(event) => setDetail("deliverables", event.target.value)} />
            {error("extra_data.deliverables") ? <span className="mt-1 block text-xs text-red-600">{error("extra_data.deliverables")}</span> : null}
        </label>
    </div>;
};

export default function BusinessShowcaseServiceForm() {
    return (
        <BusinessShowcaseEntryForm
            type="services"
            singular="Service"
            description="Describe a service customers can inquire about."
            imageLabel="Service Image"
            renderAdditionalBasicFields={renderSolutionDetails}
        />
    );
}
