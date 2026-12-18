import { ChevronDown, ChevronRight, Edit, MoreVertical, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Avatar from "@backend/components/common/Avatar";
import RequiredMark from "@backend/components/input/RequiredMark";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { AddButton, CancelButton, SaveButton, TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";

const inputClass = "w-full rounded border p-2 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const messageOf = (error, fallback) => Object.values(error.response?.data?.errors || {}).flat()[0] || error.response?.data?.message || fallback;

function Heading({ title, description, children }) {
    return <div className="mb-6 flex items-center justify-between gap-3"><div><h1 className="text-3xl font-bold">{title}</h1><p className="mt-1 text-gray-600">{description}</p></div>{children}</div>;
}

function PermissionCheckbox({ checked, indeterminate, ...props }) {
    const ref = useRef(null);
    useEffect(() => { if (ref.current) ref.current.indeterminate = Boolean(indeterminate && !checked); }, [checked, indeterminate]);
    return <input {...props} ref={ref} type="checkbox" checked={checked} aria-checked={indeterminate && !checked ? "mixed" : checked} />;
}

function RoleDialog({ open, role, permissions, onClose, onSaved }) {
    const [form, setForm] = useState({ name: "", description: "", is_active: true, permission_ids: [] });
    const [search, setSearch] = useState("");
    const [collapsed, setCollapsed] = useState({});
    const [saving, setSaving] = useState(false);
    const [nameError, setNameError] = useState("");

    useEffect(() => {
        if (!open) return;
        setForm(role ? { name: role.name, description: role.description || "", is_active: role.is_active, permission_ids: role.permission_ids || [] } : { name: "", description: "", is_active: true, permission_ids: [] });
        setSearch(""); setCollapsed({}); setNameError("");
    }, [open, role]);

    const groups = useMemo(() => permissions.reduce((result, item) => ({ ...result, [item.group || "Other"]: [...(result[item.group || "Other"] || []), item] }), {}), [permissions]);
    const visibleGroups = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return groups;
        return Object.fromEntries(Object.entries(groups).flatMap(([name, items]) => {
            const matches = name.toLowerCase().includes(query) ? items : items.filter((item) => item.name.toLowerCase().includes(query));
            return matches.length ? [[name, matches]] : [];
        }));
    }, [groups, search]);
    const selectedCount = permissions.filter((item) => form.permission_ids.includes(item.id)).length;
    const toggleIds = (ids, checked) => setForm((current) => ({ ...current, permission_ids: checked ? [...new Set([...current.permission_ids, ...ids])] : current.permission_ids.filter((id) => !ids.includes(id)) }));

    const save = async () => {
        if (!form.name.trim()) { setNameError("Role name is required."); return; }
        setSaving(true); setNameError("");
        try {
            const response = role ? await sellerApi.updateRole(role.id, form) : await sellerApi.createRole(form);
            toastNotify.success(role ? "Role updated successfully" : "Role created successfully");
            onSaved(response.data.data);
        } catch (error) { toastNotify.error(messageOf(error, "Failed to save role")); }
        finally { setSaving(false); }
    };

    return <Dialog open={open} onOpenChange={(value) => !value && onClose()}><DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-6xl overflow-y-auto"><DialogHeader><DialogTitle>{role ? "Edit Role" : "Add Role"}</DialogTitle></DialogHeader>
        <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-[1fr_180px]"><label className="text-sm font-medium">Role Name<RequiredMark /><input className={`${inputClass} mt-1 ${nameError ? "border-red-500" : ""}`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />{nameError ? <p className="mt-1 text-sm text-red-600">{nameError}</p> : null}</label><label className="text-sm font-medium">Status<select className={`${inputClass} mt-1`} value={form.is_active ? "1" : "0"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "1" })}><option value="1">Active</option><option value="0">Inactive</option></select></label></div>
        <label className="block text-sm font-medium">Description<textarea className={`${inputClass} mt-1`} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <div><div className="mb-3 grid gap-3 border-b pb-3 sm:grid-cols-[1fr_minmax(260px,384px)] sm:items-center"><div><h3 className="text-lg font-semibold">Set Permissions</h3><label className="mt-1 flex items-center gap-2 text-sm text-gray-600"><PermissionCheckbox checked={permissions.length > 0 && selectedCount === permissions.length} indeterminate={selectedCount > 0 && selectedCount < permissions.length} onChange={(e) => setForm({ ...form, permission_ids: e.target.checked ? permissions.map((item) => item.id) : [] })} /><span className="font-medium">All permissions</span><span className="text-xs">({selectedCount} / {permissions.length})</span></label></div><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" /><input className="w-full rounded-md border py-2 pl-9 pr-9 text-sm outline-none focus:ring-2 focus:ring-blue-100" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search permissions..." />{search ? <button type="button" onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2"><X className="size-4" /></button> : null}</div></div>
        <div className="max-h-96 space-y-2 overflow-y-auto">{Object.entries(visibleGroups).map(([name, items]) => { const all = groups[name]; const ids = all.map((item) => item.id); const count = ids.filter((id) => form.permission_ids.includes(id)).length; const closed = !search && collapsed[name]; return <div key={name} className="overflow-hidden rounded-md border"><div className="flex items-center gap-2 bg-gray-50 px-3 py-2"><button type="button" onClick={() => setCollapsed((value) => ({ ...value, [name]: !value[name] }))}>{closed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}</button><label className="flex flex-1 items-center gap-2 text-sm font-semibold"><PermissionCheckbox checked={count === ids.length} indeterminate={count > 0 && count < ids.length} onChange={(e) => toggleIds(ids, e.target.checked)} /><span className="capitalize">{name}</span><span className="ml-auto text-xs font-normal text-gray-500">{count} / {ids.length}</span></label></div>{!closed ? <div className="grid gap-2 p-3 pl-10 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <label key={item.id} className="flex items-start gap-2 rounded border p-2 text-xs hover:bg-gray-50"><input className="mt-0.5" type="checkbox" checked={form.permission_ids.includes(item.id)} onChange={(e) => toggleIds([item.id], e.target.checked)} />{item.name}</label>)}</div> : null}</div>; })}{!Object.keys(visibleGroups).length ? <div className="rounded-md border border-dashed p-8 text-center text-sm text-gray-500">No permissions found</div> : null}</div></div></div>
        <DialogFooter><CancelButton onClick={onClose}>Cancel</CancelButton><SaveButton disabled={saving} onClick={save}>{saving ? "Saving..." : role ? "Update Role" : "Create Role"}</SaveButton></DialogFooter>
    </DialogContent></Dialog>;
}

export function SellerRoles() {
    const canManage = useSellerCan()("seller-roles-manage");
    const [roles, setRoles] = useState([]), [permissions, setPermissions] = useState([]), [loading, setLoading] = useState(true), [filters, setFilters] = useState({ search: "" }), [cursor, setCursor] = useState(null), [meta, setMeta] = useState({ pagination_type: "cursor" }), [open, setOpen] = useState(false), [editing, setEditing] = useState(null);
    const confirm = useConfirmAlertModalHook();
    const load = async (nextFilters = filters, nextCursor = cursor) => { setLoading(true); try { const { data } = await sellerApi.roles({ search: nextFilters.search || undefined, cursor: nextCursor || undefined, per_page: 20 }); setRoles(data.data || []); setMeta(data.meta || {}); } catch (error) { toastNotify.error(messageOf(error, "Failed to load roles")); } finally { setLoading(false); } };
    useEffect(() => { load(); }, [cursor]);
    useEffect(() => { if (canManage) sellerApi.rolePermissions().then(({ data }) => setPermissions(data.data || [])).catch(() => toastNotify.error("Failed to load permissions")); }, [canManage]);
    const remove = async (role) => { const yes = await confirm.configAlertModal({ title: "Delete Role", message: `Are you sure you want to delete role "${role.name}"?`, type: "danger", confirmText: "Yes, Delete", cancelText: "Cancel" }); if (!yes) return; try { await sellerApi.deleteRole(role.id); toastNotify.success("Role deleted successfully"); await load(); } catch (error) { toastNotify.error(messageOf(error, "Delete failed")); } confirm.handleAlertClose(); };
    return <><Heading title="Roles & Permissions" description="Manage seller staff roles and permissions">{canManage ? <AddButton onClick={() => { setEditing(null); setOpen(true); }}>Add Role</AddButton> : null}</Heading><DataTableFilters title="Role List" variant="dropdown" fields={[{ name: "search", type: "search", placeholder: "Search roles...", showInToolbar: true }]} filters={filters} setFilters={setFilters} manual={false} onSearch={(value) => { setCursor(null); load(value, null); }} onReset={() => { const value = { search: "" }; setFilters(value); setCursor(null); load(value, null); }} debounceMs={500} />
    <div className="rounded-b-xl border common-border-color bg-white shadow-sales-report"><Table><TableHeader><TableRow><TableHead>S.N</TableHead><TableHead>Role Name</TableHead><TableHead>Permissions</TableHead><TableHead>Staff</TableHead><TableHead>Status</TableHead>{canManage ? <TableHead className="text-right">Actions</TableHead> : null}</TableRow></TableHeader><TableBody>{loading ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-gray-500">Loading roles...</TableCell></TableRow> : roles.length ? roles.map((role, index) => <TableRow key={role.id}><TableCell>{index + 1}.</TableCell><TableCell><b>{role.name}</b>{role.description ? <p className="text-xs text-gray-500">{role.description}</p> : null}</TableCell><TableCell>{role.is_system ? <span className="text-sm italic text-gray-500">Full Permissions</span> : <div className="flex flex-wrap gap-1">{role.permissions?.slice(0, 3).map((item) => <span key={item.id} className="rounded bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-800">{item.name}</span>)}{role.permissions?.length > 3 ? <span className="rounded bg-gray-200 px-2 py-1 text-xs">+{role.permissions.length - 3}</span> : null}</div>}</TableCell><TableCell>{role.members_count}</TableCell><TableCell><span className={`rounded-full px-2 py-1 text-xs ${role.is_active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>{role.is_active ? "Active" : "Inactive"}</span></TableCell>{canManage ? <TableCell>{role.is_system ? <span className="text-sm italic text-gray-500">No edits allowed</span> : <div className="flex justify-end gap-1"><TableEditButton onClick={() => { setEditing(role); setOpen(true); }}>Edit</TableEditButton><TableDeleteButton onClick={() => remove(role)}>Delete</TableDeleteButton></div>}</TableCell> : null}</TableRow>) : <TableRow><TableCell colSpan={6} className="p-8 text-center text-gray-500">No roles found. {canManage ? <button className="text-violet-600" onClick={() => setOpen(true)}>Add one now</button> : null}</TableCell></TableRow>}</TableBody></Table><DataTablePagination meta={meta} cursor={cursor} setCursor={setCursor} loading={loading} /></div>
    <RoleDialog open={open} role={editing} permissions={permissions} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} /><ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} /></>;
}

function StaffDialog({ open, member, roles, onClose, onSaved }) {
    const blank = { name: "", email: "", password: "", role_id: "", job_title: "", status: "active" };
    const [form, setForm] = useState(blank), [saving, setSaving] = useState(false);
    useEffect(() => { setForm(member ? { role_id: member.role.id, job_title: member.job_title || "", status: member.status } : blank); }, [open, member]);
    const save = async () => { setSaving(true); try { member ? await sellerApi.updateStaff(member.id, form) : await sellerApi.createStaff(form); toastNotify.success(member ? "Staff updated successfully" : "Staff added successfully"); onSaved(); } catch (error) { toastNotify.error(messageOf(error, "Failed to save staff")); } finally { setSaving(false); } };
    return <Dialog open={open} onOpenChange={(value) => !value && onClose()}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{member ? "Edit Staff" : "Add Staff"}</DialogTitle></DialogHeader><div className="grid gap-4 sm:grid-cols-2">{member ? <div className="sm:col-span-2 rounded border bg-gray-50 p-3"><b>{member.user.name}</b><p className="text-sm text-gray-500">{member.user.email}</p></div> : <><label className="text-sm font-medium">Full Name<RequiredMark /><input className={`${inputClass} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="text-sm font-medium">Email<RequiredMark /><input type="email" className={`${inputClass} mt-1`} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label className="sm:col-span-2 text-sm font-medium">Temporary Password<input type="password" className={`${inputClass} mt-1`} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Required only for a new user" /></label></>}<label className="text-sm font-medium">Role<RequiredMark /><select className={`${inputClass} mt-1`} value={form.role_id} onChange={(e) => setForm({ ...form, role_id: Number(e.target.value) || "" })}><option value="">Select Role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label><label className="text-sm font-medium">Status<select className={`${inputClass} mt-1`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></select></label><label className="sm:col-span-2 text-sm font-medium">Job Title<input className={`${inputClass} mt-1`} value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} /></label></div><DialogFooter><CancelButton onClick={onClose}>Cancel</CancelButton><SaveButton disabled={saving || !form.role_id} onClick={save}>{saving ? "Saving..." : member ? "Update Staff" : "Add Staff"}</SaveButton></DialogFooter></DialogContent></Dialog>;
}

export function SellerStaff() {
    const canManage = useSellerCan()("seller-staff-manage");
    const [staff, setStaff] = useState([]), [roles, setRoles] = useState([]), [loading, setLoading] = useState(true), [filters, setFilters] = useState({ search: "", role_id: "", status: "" }), [cursor, setCursor] = useState(null), [meta, setMeta] = useState({ pagination_type: "cursor" }), [open, setOpen] = useState(false), [editing, setEditing] = useState(null);
    const confirm = useConfirmAlertModalHook();
    const load = async (nextFilters = filters, nextCursor = cursor) => { setLoading(true); try { const { data } = await sellerApi.staff({ ...nextFilters, cursor: nextCursor || undefined, per_page: 20 }); setStaff(data.data || []); setMeta(data.meta || {}); } catch (error) { toastNotify.error(messageOf(error, "Failed to load staff")); } finally { setLoading(false); } };
    useEffect(() => { load(); }, [cursor]);
    useEffect(() => { if (canManage) sellerApi.roleOptions().then(({ data }) => setRoles(data.data || [])).catch(() => toastNotify.error("Failed to load roles")); }, [canManage]);
    const fields = useMemo(() => [{ name: "search", type: "search", placeholder: "Search by name or email...", showInToolbar: true }, { name: "role_id", type: "select", placeholder: "All Roles", options: roles.map((role) => ({ value: String(role.id), label: role.name })) }, { name: "status", type: "select", placeholder: "All Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }], [roles]);
    const add = (member = null) => { if (!member && !roles.length) { toastNotify.error("Create an active role before adding staff."); return; } setEditing(member); setOpen(true); };
    const remove = async (member) => { const yes = await confirm.configAlertModal({ title: "Remove Staff Access", message: `Remove ${member.user.name} from this seller workspace?`, type: "danger", confirmText: "Yes, Remove", cancelText: "Cancel" }); if (!yes) return; try { await sellerApi.deleteStaff(member.id); toastNotify.success("Staff access removed"); await load(); } catch (error) { toastNotify.error(messageOf(error, "Remove failed")); } confirm.handleAlertClose(); };
    return <><Heading title="Staff List" description="Manage seller staff members and roles">{canManage ? <div className="flex items-center gap-3"><Link to="/seller/roles" className="text-sm font-medium text-blue-700 hover:underline">Manage Roles</Link><AddButton onClick={() => add()}>Add Staff</AddButton></div> : null}</Heading><DataTableFilters title="Staff List" variant="dropdown" fields={fields} filters={filters} setFilters={setFilters} manual={false} onSearch={(value) => { setCursor(null); load(value, null); }} onReset={() => { const value = { search: "", role_id: "", status: "" }; setFilters(value); setCursor(null); load(value, null); }} debounceMs={500} />
    <div className="rounded-b-xl border common-border-color bg-white shadow-sales-report"><Table><TableHeader><TableRow><TableHead>S.N</TableHead><TableHead>Photo</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Job Title</TableHead><TableHead>Status</TableHead>{canManage ? <TableHead className="text-right">Actions</TableHead> : null}</TableRow></TableHeader><TableBody>{loading ? <TableRow><TableCell colSpan={8} className="py-8 text-center">Loading staff...</TableCell></TableRow> : staff.length ? staff.map((member, index) => <TableRow key={member.id}><TableCell>{index + 1}.</TableCell><TableCell><Avatar name={member.user.name} imageUrl={member.user.photo_url} size="md" /></TableCell><TableCell className="font-medium">{member.user.name}</TableCell><TableCell>{member.user.email}</TableCell><TableCell>{member.role.name}</TableCell><TableCell>{member.job_title || "-"}</TableCell><TableCell><span className={`rounded-full px-2 py-1 text-xs ${member.status === "active" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>{member.status === "active" ? "Active" : "Inactive"}</span></TableCell>{canManage ? <TableCell className="text-right"><DropdownMenu modal={false}><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-9 bg-gray-100"><MoreVertical size={16} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => add(member)}><Edit size={16} /> Edit</DropdownMenuItem><DropdownMenuItem className="text-red-600" onClick={() => remove(member)}><Trash2 size={14} /> Remove</DropdownMenuItem></DropdownMenuContent></DropdownMenu></TableCell> : null}</TableRow>) : <TableRow><TableCell colSpan={8} className="p-8 text-center text-gray-500">No staff members found. {canManage ? roles.length ? <button onClick={() => add()} className="text-violet-600">Add one now</button> : <Link to="/seller/roles" className="text-violet-600">Create a role first</Link> : null}</TableCell></TableRow>}</TableBody></Table><DataTablePagination meta={meta} cursor={cursor} setCursor={setCursor} loading={loading} /></div>
    <StaffDialog open={open} member={editing} roles={roles} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} /><ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} /></>;
}
