import { useEffect, useState } from "react";

import api from "@backend/api/axios";

const SiteSectionEditor = ({ type }) => {
    const [content, setContent] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        api.get(`/site-section/${type}`)
            .then((res) => setContent(res.data?.content || {}))
            .finally(() => setLoading(false));
    }, [type]);

    const handleChange = (e) => {
        setContent({ ...content, [e.target.name]: e.target.value });
    };

    const handleMenuChange = (idx, field, value) => {
        const menu = [...(content.menu || [])];
        menu[idx][field] = value;
        setContent({ ...content, menu });
    };

    const addMenuItem = () => {
        setContent({ ...content, menu: [...(content.menu || []), { label: "", link: "" }] });
    };

    const save = () => {
        setSaving(true);
        api.post(`/site-section/${type}`, { content }).finally(() => setSaving(false));
    };

    if (loading) return <div>Loading...</div>;

    return (
        <div>
            <h2>Edit {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
            <div>
                <label>
                    Logo URL:{" "}
                    <input name="logo" value={content.logo || ""} onChange={handleChange} />
                </label>
            </div>
            <div>
                <h4>Menu</h4>
                {(content.menu || []).map((item, idx) => (
                    <div key={idx}>
                        <input
                            placeholder="Label"
                            value={item.label}
                            onChange={(e) => handleMenuChange(idx, "label", e.target.value)}
                        />
                        <input
                            placeholder="Link"
                            value={item.link}
                            onChange={(e) => handleMenuChange(idx, "link", e.target.value)}
                        />
                    </div>
                ))}
                <button type="button" onClick={addMenuItem}>
                    Add Menu Item
                </button>
            </div>
            <button onClick={save} disabled={saving}>
                {saving ? "Saving..." : "Save"}
            </button>
        </div>
    );
};

export default SiteSectionEditor;
