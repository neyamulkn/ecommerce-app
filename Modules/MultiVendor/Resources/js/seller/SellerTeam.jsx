import { useEffect, useMemo, useState } from "react";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import CommonModal from "@backend/components/modal/CommonModal";
import ConfirmModal from "@backend/components/modal/ConfirmModal";
import { useConfirmModal } from "@backend/components/modal/useConfirmModal";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";

const inputClass =
    "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

function PageHeader({ title, description, action }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
            </div>
            {action}
        </div>
    );
}

function Notice({ error, notice }) {
    if (!error && !notice) return null;
    return (
        <p
            role={error ? "alert" : "status"}
            className={`rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}
        >
            {error || notice}
        </p>
    );
}

function Field({ label, required, children }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label} {required ? <span className="text-red-500">*</span> : null}
            {children}
        </label>
    );
}

function ModalActions({ busy, submitLabel, onClose }) {
    return (
        <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold">
                Cancel
            </button>
            <button type="submit" form="seller-team-form" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? "Saving..." : submitLabel}
            </button>
        </div>
    );
}

const emptyRole = { name: "", description: "", is_active: true, permission_ids: [] };

function RoleModal({ open, role, permissions, onClose, onSaved }) {
    const [form, setForm] = useState(emptyRole);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const grouped = useMemo(() => permissions.reduce((groups, permission) => {
        const group = permission.group || "Other";
        groups[group] = [...(groups[group] || []), permission];
        return groups;
    }, {}), [permissions]);

    useEffect(() => {
        setForm(role ? {
            name: role.name,
            description: role.description || "",
            is_active: role.is_active,
            permission_ids: role.permission_ids || [],
        } : emptyRole);
        setError("");
    }, [role, open]);

    const togglePermission = (id) => setForm((current) => ({
        ...current,
        permission_ids: current.permission_ids.includes(id)
            ? current.permission_ids.filter((permissionId) => permissionId !== id)
            : [...current.permission_ids, id],
    }));

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
            const response = role
                ? await sellerApi.updateRole(role.id, form)
                : await sellerApi.createRole(form);
            onSaved(response.data.data, role ? "Role updated." : "Role created.");
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setBusy(false);
        }
    };

    return (
        <CommonModal
            isOpen={open}
            onClose={onClose}
            title={role ? "Edit role" : "Create role"}
            width="max-w-3xl"
            height="max-h-[75vh]"
            footer={<ModalActions busy={busy} submitLabel={role ? "Save changes" : "Create role"} onClose={onClose} />}
        >
            <form id="seller-team-form" onSubmit={submit} className="space-y-5 pt-4">
                <Notice error={error} />
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Role name" required>
                        <input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Product manager" required />
                    </Field>
                    <Field label="Status">
                        <select className={inputClass} value={form.is_active ? "1" : "0"} onChange={(event) => setForm({ ...form, is_active: event.target.value === "1" })}>
                            <option value="1">Active</option>
                            <option value="0">Inactive</option>
                        </select>
                    </Field>
                </div>
                <Field label="Description">
                    <textarea className={inputClass} rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What can this role do?" />
                </Field>
                <div>
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-slate-900">Permissions</h3>
                        <button type="button" className="text-sm font-semibold text-blue-700" onClick={() => setForm({ ...form, permission_ids: permissions.map((item) => item.id) })}>
                            Select all
                        </button>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {Object.entries(grouped).map(([group, items]) => (
                            <section key={group} className="rounded-xl border border-slate-200 p-4">
                                <h4 className="mb-3 font-semibold text-slate-800">{group}</h4>
                                <div className="space-y-2">
                                    {items.map((permission) => (
                                        <label key={permission.id} className="flex items-start gap-2 text-sm text-slate-600">
                                            <input type="checkbox" className="mt-0.5" checked={form.permission_ids.includes(permission.id)} onChange={() => togglePermission(permission.id)} />
                                            <span>{permission.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                </div>
            </form>
        </CommonModal>
    );
}

export function SellerRoles() {
    const can = useSellerCan();
    const canManage = can("seller-roles-manage");
    const [roles, setRoles] = useState([]);
    const [permissions, setPermissions] = useState([]);
    const [filters, setFilters] = useState({ search: "" });
    const [query, setQuery] = useState({ search: "" });
    const [cursor, setCursor] = useState(null);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [editing, setEditing] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const { openModal, modalProps } = useConfirmModal();

    const load = () => {
        setLoading(true);
        setError("");
        sellerApi.roles({ ...query, cursor, per_page: 20 })
            .then(({ data }) => { setRoles(data.data); setMeta(data.meta || {}); })
            .catch((requestError) => setError(errorMessage(requestError)))
            .finally(() => setLoading(false));
    };
    useEffect(load, [query, cursor]);
    useEffect(() => {
        if (canManage) sellerApi.rolePermissions().then(({ data }) => setPermissions(data.data || [])).catch(() => {});
    }, [canManage]);

    const saved = (role, message) => {
        setRoles((current) => {
            const exists = current.some((item) => item.id === role.id);
            return exists ? current.map((item) => item.id === role.id ? role : item) : [role, ...current];
        });
        setNotice(message);
        setModalOpen(false);
    };
    const remove = (role) => openModal({
        variant: "danger",
        title: "Delete role?",
        message: `Delete ${role.name}? Roles assigned to staff cannot be deleted.`,
        confirmLabel: "Delete role",
        onConfirm: async () => {
            try {
                await sellerApi.deleteRole(role.id);
                setRoles((current) => current.filter((item) => item.id !== role.id));
                setNotice("Role deleted.");
            } catch (requestError) { setError(errorMessage(requestError)); }
        },
    });

    return (
        <section className="space-y-5">
            <PageHeader title="Roles & permissions" description="Control what each staff role can access in this seller workspace." action={canManage ? <button onClick={() => { setEditing(null); setModalOpen(true); }} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Create role</button> : null} />
            <Notice error={error} notice={notice} />
            <DataTableFilters variant="compact" fields={[{ name: "search", type: "search", placeholder: "Search roles" }]} filters={filters} setFilters={setFilters} onSearch={() => { setCursor(null); setQuery(filters); }} onReset={() => { setFilters({ search: "" }); setQuery({ search: "" }); setCursor(null); }} />
            <div className="data-table-shell overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Role</th><th className="px-4 py-3">Permissions</th><th className="px-4 py-3">Staff</th><th className="px-4 py-3">Status</th>{canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {roles.map((role) => <tr key={role.id}><td className="px-4 py-3"><p className="font-semibold text-slate-900">{role.name}</p><p className="text-xs text-slate-500">{role.description || "No description"}</p></td><td className="px-4 py-3">{role.permission_ids?.length || 0}</td><td className="px-4 py-3">{role.members_count}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${role.is_active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}>{role.is_active ? "Active" : "Inactive"}</span></td>{canManage ? <td className="px-4 py-3 text-right"><button className="mr-3 font-semibold text-blue-700" onClick={() => { setEditing(role); setModalOpen(true); }}>Edit</button><button className="font-semibold text-red-600" onClick={() => remove(role)}>Delete</button></td> : null}</tr>)}
                    </tbody>
                </table>
                {!roles.length && !loading ? <p className="p-8 text-center text-sm text-slate-500">No roles found. Create a role before adding staff.</p> : null}
                <DataTablePagination meta={meta} cursor={cursor} setCursor={setCursor} loading={loading} />
            </div>
            {loading ? <p className="text-sm text-slate-500">Loading roles...</p> : null}
            <RoleModal open={modalOpen} role={editing} permissions={permissions} onClose={() => setModalOpen(false)} onSaved={saved} />
            <ConfirmModal {...modalProps} />
        </section>
    );
}

const emptyStaff = { name: "", email: "", password: "", role_id: "", job_title: "", status: "active" };

function StaffModal({ open, member, roles, onClose, onSaved }) {
    const [form, setForm] = useState(emptyStaff);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        setForm(member ? { role_id: member.role.id, job_title: member.job_title || "", status: member.status } : emptyStaff);
        setError("");
    }, [member, open]);
    const submit = async (event) => {
        event.preventDefault(); setBusy(true); setError("");
        try {
            const response = member ? await sellerApi.updateStaff(member.id, form) : await sellerApi.createStaff(form);
            onSaved(response.data.data, member ? "Staff member updated." : "Staff member added.");
        } catch (requestError) { setError(errorMessage(requestError)); } finally { setBusy(false); }
    };
    return (
        <CommonModal isOpen={open} onClose={onClose} title={member ? "Edit staff access" : "Add staff member"} width="max-w-xl" footer={<ModalActions busy={busy} submitLabel={member ? "Save changes" : "Add staff"} onClose={onClose} />}>
            <form id="seller-team-form" onSubmit={submit} className="space-y-4 pt-4">
                <Notice error={error} />
                {!member ? <><div className="grid gap-4 sm:grid-cols-2"><Field label="Full name" required><input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></Field><Field label="Email" required><input type="email" className={inputClass} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></Field></div><Field label="Temporary password"><input type="password" className={inputClass} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Required only for a new user" /><span className="mt-1 block text-xs font-normal text-slate-500">If this email already has an account, its password will not change.</span></Field></> : <div className="rounded-xl bg-slate-50 p-3"><p className="font-semibold text-slate-900">{member.user.name}</p><p className="text-sm text-slate-500">{member.user.email}</p></div>}
                <div className="grid gap-4 sm:grid-cols-2"><Field label="Role" required><select className={inputClass} value={form.role_id} onChange={(event) => setForm({ ...form, role_id: Number(event.target.value) || "" })} required><option value="">Select role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></Field><Field label="Status"><select className={inputClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></select></Field></div>
                <Field label="Job title"><input className={inputClass} value={form.job_title} onChange={(event) => setForm({ ...form, job_title: event.target.value })} placeholder="e.g. Store manager" /></Field>
            </form>
        </CommonModal>
    );
}

export function SellerStaff() {
    const can = useSellerCan(); const canManage = can("seller-staff-manage");
    const [staff, setStaff] = useState([]); const [roles, setRoles] = useState([]);
    const [filters, setFilters] = useState({ search: "", status: "" }); const [query, setQuery] = useState(filters); const [cursor, setCursor] = useState(null); const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [editing, setEditing] = useState(null); const [modalOpen, setModalOpen] = useState(false); const { openModal, modalProps } = useConfirmModal();
    const load = () => { setLoading(true); setError(""); sellerApi.staff({ ...query, cursor, per_page: 20 }).then(({ data }) => { setStaff(data.data); setMeta(data.meta || {}); }).catch((requestError) => setError(errorMessage(requestError))).finally(() => setLoading(false)); };
    useEffect(load, [query, cursor]);
    useEffect(() => { if (canManage) sellerApi.roleOptions().then(({ data }) => setRoles(data.data || [])).catch(() => {}); }, [canManage]);
    const saved = (member, message) => { setStaff((current) => current.some((item) => item.id === member.id) ? current.map((item) => item.id === member.id ? member : item) : [member, ...current]); setNotice(message); setModalOpen(false); };
    const remove = (member) => openModal({ variant: "danger", title: "Remove staff access?", message: `${member.user.name} will no longer be able to access this seller workspace.`, confirmLabel: "Remove access", onConfirm: async () => { try { await sellerApi.deleteStaff(member.id); setStaff((current) => current.filter((item) => item.id !== member.id)); setNotice("Staff access removed."); } catch (requestError) { setError(errorMessage(requestError)); } } });
    return <section className="space-y-5"><PageHeader title="Staff" description="Give team members access without sharing the seller owner account." action={canManage ? <button disabled={!roles.length} title={!roles.length ? "Create a role first" : "Add staff member"} onClick={() => { setEditing(null); setModalOpen(true); }} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Add staff</button> : null} /><Notice error={error} notice={notice} />
        <DataTableFilters variant="compact" fields={[{ name: "search", type: "search", placeholder: "Search name or email" }, { name: "status", type: "select", placeholder: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }]} filters={filters} setFilters={setFilters} onSearch={() => { setCursor(null); setQuery({ ...filters }); }} onReset={() => { const reset = { search: "", status: "" }; setFilters(reset); setQuery(reset); setCursor(null); }} />
        <div className="data-table-shell overflow-x-auto rounded-b-xl border border-slate-200 bg-white"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Staff member</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Job title</th><th className="px-4 py-3">Status</th>{canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}</tr></thead><tbody className="divide-y divide-slate-100">{staff.map((member) => <tr key={member.id}><td className="px-4 py-3"><p className="font-semibold text-slate-900">{member.user.name}</p><p className="text-xs text-slate-500">{member.user.email}</p></td><td className="px-4 py-3">{member.role.name}</td><td className="px-4 py-3">{member.job_title || "—"}</td><td className="px-4 py-3 capitalize">{member.status}</td>{canManage ? <td className="px-4 py-3 text-right"><button className="mr-3 font-semibold text-blue-700" onClick={() => { setEditing(member); setModalOpen(true); }}>Edit</button><button className="font-semibold text-red-600" onClick={() => remove(member)}>Remove</button></td> : null}</tr>)}</tbody></table>{!staff.length && !loading ? <p className="p-8 text-center text-sm text-slate-500">No staff found.</p> : null}<DataTablePagination meta={meta} cursor={cursor} setCursor={setCursor} loading={loading} /></div>
        {loading ? <p className="text-sm text-slate-500">Loading staff...</p> : null}<StaffModal open={modalOpen} member={editing} roles={roles} onClose={() => setModalOpen(false)} onSaved={saved} /><ConfirmModal {...modalProps} /></section>;
}
