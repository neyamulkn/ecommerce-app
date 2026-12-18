import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

import api from '@backend/api/axios';
import RequiredMark from '@backend/components/input/RequiredMark';
import { AddButton, SaveButton, CancelButton, TableDeleteButton, TableEditButton } from '@backend/components/ui/buttons';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@backend/components/ui/dialog';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@backend/components/ui/table';
import useCan from '@backend/hooks/useCan';
import { SIDEBAR_REFRESH_EVENT } from '@backend/layouts/partials/AppSidebar';
import { useConfirmAlertModalHook, ConfirmAlertModal } from '@backend/modal/ConfirmAlertModal';
import { toastNotify } from '@backend/utils/toast';

function PermissionCheckbox({ checked, indeterminate = false, ...props }) {
  const checkboxRef = useRef(null);

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate = indeterminate && !checked;
    }
  }, [checked, indeterminate]);

  return (
    <input
      {...props}
      ref={checkboxRef}
      type="checkbox"
      checked={checked}
      aria-checked={indeterminate && !checked ? 'mixed' : checked}
    />
  );
}

export default function RolesPage() {
  const can = useCan();
  const canCreateRole = can('role-create');
  const canEditRole = can('role-edit');
  const canDeleteRole = can('role-delete');
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const confirmModal = useConfirmAlertModalHook();

  const refreshSidebarMenus = () => {
    window.dispatchEvent(new Event(SIDEBAR_REFRESH_EVENT));
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([api.get('/roles'), api.get('/permissions')]);
      setRoles(rolesRes.data);
      setPermissions(permsRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [roleErrors, setRoleErrors] = useState({});
  const roleNameInputRef = useRef(null);
  const [selectedPermissions, setSelectedPermissions] = useState([]);
  const [permissionSearch, setPermissionSearch] = useState('');
  const [collapsedModules, setCollapsedModules] = useState({});

  const permissionModules = React.useMemo(() => {
    const modules = {};

    permissions.forEach((perm) => {
      const module = perm.module || {};
      const parent = module.parent || null;
      const moduleKey = `module-${parent?.id || module.id || 'other'}`;
      const moduleName = parent?.name || module.name || 'Other';
      const submoduleKey = parent ? `submodule-${module.id}` : `module-${module.id || 'other'}-root`;
      const submoduleName = parent ? module.name : module.name || moduleName;
      const sidebarGroup = String(parent?.sidebar_group || module.sidebar_group || 'OTHER').trim() || 'OTHER';

      if (!modules[moduleKey]) {
        modules[moduleKey] = {
          name: moduleName,
          sidebarGroup,
          sortOrder: Number(parent?.sort_order ?? module.sort_order ?? 0),
          id: Number(parent?.id ?? module.id ?? 0),
          submodules: {},
        };
      }

      if (!modules[moduleKey].submodules[submoduleKey]) {
        modules[moduleKey].submodules[submoduleKey] = {
          name: submoduleName,
          sortOrder: Number(module.sort_order ?? 0),
          id: Number(module.id ?? 0),
          permissions: [],
        };
      }

      modules[moduleKey].submodules[submoduleKey].permissions.push(perm);
    });

    const sortedModules = Object.entries(modules)
      .sort(([, left], [, right]) => left.sortOrder - right.sortOrder || left.id - right.id);
    const sidebarGroups = new Map();

    sortedModules.forEach(([moduleKey, moduleGroup]) => {
      moduleGroup.submodules = Object.fromEntries(
        Object.entries(moduleGroup.submodules)
          .sort(([, left], [, right]) => left.sortOrder - right.sortOrder || left.id - right.id)
          .map(([submoduleKey, submodule]) => [
            submoduleKey,
            {
              ...submodule,
              permissions: [...submodule.permissions].sort((left, right) => left.id - right.id),
            },
          ])
      );

      if (!sidebarGroups.has(moduleGroup.sidebarGroup)) {
        sidebarGroups.set(moduleGroup.sidebarGroup, []);
      }

      sidebarGroups.get(moduleGroup.sidebarGroup).push([moduleKey, moduleGroup]);
    });

    return Object.fromEntries([...sidebarGroups.values()].flat());
  }, [permissions]);

  const filteredPermissionModules = React.useMemo(() => {
    const query = permissionSearch.trim().toLowerCase();

    if (!query) {
      return permissionModules;
    }

    return Object.fromEntries(
      Object.entries(permissionModules).flatMap(([moduleKey, moduleGroup]) => {
        const groupMatches = moduleGroup.sidebarGroup.toLowerCase().includes(query);
        const moduleMatches = moduleGroup.name.toLowerCase().includes(query);
        const matchingSubmodules = Object.fromEntries(
          Object.entries(moduleGroup.submodules).flatMap(([submoduleKey, submodule]) => {
            const submoduleMatches = submodule.name.toLowerCase().includes(query);
            const matchingPermissions = groupMatches || moduleMatches || submoduleMatches
              ? submodule.permissions
              : submodule.permissions.filter((permission) => permission.name.toLowerCase().includes(query));

            return matchingPermissions.length > 0 ? [[submoduleKey, { ...submodule, permissions: matchingPermissions }]] : [];
          })
        );

        return Object.keys(matchingSubmodules).length > 0 ? [[moduleKey, { ...moduleGroup, submodules: matchingSubmodules }]] : [];
      })
    );
  }, [permissionModules, permissionSearch]);

  const visiblePermissionCount = React.useMemo(
    () =>
      Object.values(filteredPermissionModules).reduce(
        (moduleTotal, moduleGroup) => moduleTotal + Object.values(moduleGroup.submodules).reduce((submoduleTotal, submodule) => submoduleTotal + submodule.permissions.length, 0),
        0
      ),
    [filteredPermissionModules]
  );
  const selectedVisiblePermissionCount = React.useMemo(
    () => permissions.reduce((total, permission) => total + (selectedPermissions.includes(permission.id) ? 1 : 0), 0),
    [permissions, selectedPermissions]
  );

  const openRoleModal = (role = null) => {
    if ((role && !canEditRole) || (!role && !canCreateRole)) {
      toastNotify.error('You do not have permission to manage roles.');
      return;
    }

    setEditingRole(role ? { ...role } : { name: '', slug: '', role_for: 'admin' });
    setRoleErrors({});
    setSelectedPermissions(role ? (role.permissions || []).map((p) => p.id) : []);
    setPermissionSearch('');
    setCollapsedModules({});
    setRoleModalOpen(true);
  };

  const closeRoleModal = () => {
    setRoleModalOpen(false);
    setEditingRole(null);
    setRoleErrors({});
    setSelectedPermissions([]);
    setPermissionSearch('');
    setCollapsedModules({});
  };

  const handleNameChange = (name) => {
    const slug = name
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    setEditingRole((prev) => ({ ...prev, name, slug }));
    if (roleErrors.name) {
      setRoleErrors((prev) => ({ ...prev, name: undefined }));
    }
  };

  const handleCheckAll = (checked) => {
    if (checked) {
      setSelectedPermissions(permissions.map((p) => p.id));
    } else {
      setSelectedPermissions([]);
    }
  };

  const handlePermissionIdsToggle = (ids, checked) => {
    setSelectedPermissions((prev) => {
      if (checked) {
        return Array.from(new Set([...prev, ...ids]));
      }
      return prev.filter((id) => !ids.includes(id));
    });
  };

  const handleModuleToggle = (moduleGroup, checked) => {
    const ids = Object.values(moduleGroup.submodules).flatMap((submodule) => submodule.permissions.map((permission) => permission.id));

    handlePermissionIdsToggle(ids, checked);
  };

  const handleSubmoduleToggle = (submodule, checked) => {
    handlePermissionIdsToggle(
      submodule.permissions.map((permission) => permission.id),
      checked
    );
  };

  const handlePermissionToggle = (permissionId) => {
    setSelectedPermissions((prev) => (prev.includes(permissionId) ? prev.filter((id) => id !== permissionId) : [...prev, permissionId]));
  };

  const toggleModuleCollapse = (moduleKey) => {
    setCollapsedModules((prev) => ({
      ...prev,
      [moduleKey]: !prev[moduleKey],
    }));
  };

  const deleteRole = async (role) => {
    if (!canDeleteRole) {
      toastNotify.error('You do not have permission to delete roles.');
      return;
    }

    // Check if role has any users assigned
    if (role.users_count > 0 || (role.users && role.users.length > 0)) {
      toastNotify.error(`Cannot delete role. ${role.users_count || role.users?.length} user(s) are assigned to this role.`);
      return;
    }

    const confirmed = await confirmModal.configAlertModal({
      title: 'Delete Role',
      message: `Are you sure you want to delete role "${role.name}"?`,
      type: 'danger',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/roles/${role.id}`);
      setRoles(roles.filter((r) => r.id !== role.id));
      refreshSidebarMenus();
      toastNotify.success('Role deleted successfully');
    } catch (error) {
      console.error(error);
      if (error.response?.status === 422 && error.response?.data?.message) {
        toastNotify.error(error.response.data.message);
      } else {
        toastNotify.error('Delete failed');
      }
    }
    confirmModal.handleAlertClose();
  };

  const saveRole = async () => {
    const canSaveRole = editingRole?.id ? canEditRole : canCreateRole;
    if (!canSaveRole) {
      toastNotify.error('You do not have permission to save this role.');
      return;
    }

    if (!editingRole?.name?.trim()) {
      setRoleErrors({ name: 'Role name is required.' });
      requestAnimationFrame(() => roleNameInputRef.current?.focus());
      return;
    }

    setRoleErrors({});

    // Check for duplicate role name
    const existingRole = roles.find((r) => r.name.toLowerCase() === editingRole.name.toLowerCase() && r.id !== editingRole.id);
    if (existingRole) {
      toastNotify.error('A role with this name already exists');
      return;
    }

    try {
      const payload = {
        name: editingRole.name,
        slug: editingRole.slug,
        role_for: 'admin',
        permission_ids: selectedPermissions,
      };

      const response = editingRole.id ? await api.put(`/roles/${editingRole.id}`, payload) : await api.post('/roles', payload);

      if ([200, 201].includes(response.status)) {
        await loadData();
        refreshSidebarMenus();
        closeRoleModal();
        toastNotify.success(editingRole.id ? 'Role updated successfully' : 'Role created successfully');
      }
    } catch (err) {
      console.error(err);
      toastNotify.error('Save failed');
    }
  };

  if (loading) return <div className="p-6">Loading roles...</div>;

  return (
    <>
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Roles List</h1>
            <p className="text-gray-600 mt-1">Manage admin staff roles and permissions</p>
          </div>
          {canCreateRole ? (
            <AddButton title="Add Role" onClick={() => openRoleModal()}>
              Add Role
            </AddButton>
          ) : null}
        </div>
      </div>

      <div className="rounded border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Assign Users</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((role) => (
              <TableRow key={role.id}>
                <TableCell className="font-medium">{role.name}</TableCell>
                <TableCell>
                  <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded">{role.users_count}</span>
                </TableCell>
                <TableCell>
                  {role.slug === 'super-admin' ? (
                    <span className="text-sm text-gray-500 italic">Full Permissions</span>
                  ) : role.permissions && role.permissions.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {role.permissions.slice(0, 3).map((perm) => (
                        <span key={perm.id} className="bg-gray-200 text-gray-800 text-xs font-semibold px-2 py-1 rounded">
                          {perm.name}
                        </span>
                      ))}
                      {role.permissions.length > 3 && <span className="bg-gray-200 text-gray-800 text-xs font-semibold px-2 py-1 rounded">+{role.permissions.length - 3}</span>}
                    </div>
                  ) : (
                    <span className="text-sm text-gray-500">No permissions assigned</span>
                  )}
                </TableCell>
                <TableCell>
                  {role.slug === 'super-admin' ? (
                    <span className="text-sm text-gray-500 italic">No edits allowed</span>
                  ) : canEditRole || canDeleteRole ? (
                    <>
                      {canEditRole ? <TableEditButton onClick={() => openRoleModal(role)} className="mr-2" /> : null}
                      {canDeleteRole ? (
                        <TableDeleteButton
                          onClick={() => deleteRole(role)}
                          disabled={role.users_count > 0}
                          title={role.users_count > 0 ? `${role.users_count} user(s) assigned to this role` : ''}
                        />
                      ) : null}
                    </>
                  ) : (
                    <span className="text-sm text-gray-400">No actions available</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={roleModalOpen}
        onOpenChange={(open) => {
          if (!open) closeRoleModal();
        }}
      >
        <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRole?.id ? 'Edit Role' : 'Add Role'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Role Basic Info */}
            <div>
              <label className="mb-1 block text-sm font-medium">Role Name<RequiredMark /></label>
              <input
                ref={roleNameInputRef}
                type="text"
                className={`w-full rounded border p-2 outline-none transition focus:ring-2 ${roleErrors.name ? 'border-red-500 focus:border-red-500 focus:ring-red-100' : 'focus:border-blue-500 focus:ring-blue-100'}`}
                value={editingRole?.name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Enter role name"
                aria-invalid={Boolean(roleErrors.name)}
                aria-describedby={roleErrors.name ? 'role-name-error' : undefined}
              />
              {roleErrors.name ? <p id="role-name-error" className="mt-1 text-sm text-red-600">{roleErrors.name}</p> : null}
            </div>

            {/* Permissions Section */}
            <div>
              <div className="mb-3 grid gap-3 border-b pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(260px,384px)] sm:items-center">
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">Set Permissions</h3>
                  <label className="mt-1 flex w-fit items-center gap-2 text-sm text-gray-600">
                    <PermissionCheckbox
                      checked={selectedVisiblePermissionCount === permissions.length && permissions.length > 0}
                      indeterminate={selectedVisiblePermissionCount > 0 && selectedVisiblePermissionCount < permissions.length}
                      onChange={(e) => handleCheckAll(e.target.checked)}
                    />
                    <span className="font-medium text-gray-700">All permissions</span>
                    <span className="text-xs text-gray-500">
                      ({selectedVisiblePermissionCount} / {permissions.length})
                    </span>
                  </label>
                </div>
                <div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={permissionSearch}
                      onChange={(e) => setPermissionSearch(e.target.value)}
                      placeholder="Search permissions..."
                      aria-label="Search permissions"
                      className="w-full rounded-md border py-2 pl-9 pr-9 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                    {permissionSearch && (
                      <button
                        type="button"
                        onClick={() => setPermissionSearch('')}
                        title="Clear permission search"
                        aria-label="Clear permission search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                  {permissionSearch && (
                    <p className="mt-1 text-right text-xs text-gray-500">
                      {visiblePermissionCount} {visiblePermissionCount === 1 ? 'match' : 'matches'}
                    </p>
                  )}
                </div>
              </div>

              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {Object.entries(filteredPermissionModules).map(([moduleKey, moduleGroup], moduleIndex, moduleEntries) => {
                  const submodules = Object.entries(moduleGroup.submodules);
                  const completeModuleGroup = permissionModules[moduleKey];
                  const modulePermissionIds = Object.values(completeModuleGroup.submodules).flatMap((submodule) => submodule.permissions.map((permission) => permission.id));
                  const moduleSelectedCount = modulePermissionIds.filter((id) => selectedPermissions.includes(id)).length;
                  const moduleChecked = moduleSelectedCount === modulePermissionIds.length;
                  const moduleIndeterminate = moduleSelectedCount > 0 && moduleSelectedCount < modulePermissionIds.length;
                  const isCollapsed = !permissionSearch && collapsedModules[moduleKey];
                  const showGroupHeading = moduleIndex === 0 || moduleEntries[moduleIndex - 1][1].sidebarGroup !== moduleGroup.sidebarGroup;

                  return (
                    <React.Fragment key={moduleKey}>
                      {showGroupHeading && moduleGroup.sidebarGroup !== 'OTHER' ? (
                        <div className="px-1 pb-0.5 pt-2 text-xs font-semibold uppercase tracking-wider text-gray-500 first:pt-0">
                          {moduleGroup.sidebarGroup}
                        </div>
                      ) : null}
                      <div className="overflow-hidden rounded-md border bg-white">
                        <div className="flex items-center gap-2 bg-gray-50 px-3 py-2">
                          <button
                            type="button"
                            onClick={() => toggleModuleCollapse(moduleKey)}
                            title={isCollapsed ? `Expand ${moduleGroup.name}` : `Collapse ${moduleGroup.name}`}
                            aria-expanded={!isCollapsed}
                            className="rounded p-1 text-gray-500 hover:bg-gray-200 hover:text-gray-900"
                          >
                            {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                          </button>
                          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
                            <PermissionCheckbox
                              checked={moduleChecked}
                              indeterminate={moduleIndeterminate}
                              onChange={(e) => handleModuleToggle(completeModuleGroup, e.target.checked)}
                            />
                            <span className="truncate">{moduleGroup.name}</span>
                            <span className="ml-auto shrink-0 text-xs font-normal text-gray-500">
                              {moduleSelectedCount} / {modulePermissionIds.length}
                            </span>
                          </label>
                        </div>

                        {!isCollapsed && (
                          <div className="space-y-3 p-3 pl-10">
                            {submodules.map(([submoduleKey, submodule]) => {
                              const completeSubmodule = completeModuleGroup.submodules[submoduleKey];
                              const submodulePermissionIds = completeSubmodule.permissions.map((permission) => permission.id);
                              const submoduleSelectedCount = submodulePermissionIds.filter((id) => selectedPermissions.includes(id)).length;
                              const submoduleChecked = submoduleSelectedCount === submodulePermissionIds.length;
                              const submoduleIndeterminate = submoduleSelectedCount > 0 && submoduleSelectedCount < submodulePermissionIds.length;

                              return (
                                <div key={submoduleKey} className="grid gap-2 rounded lg:grid-cols-[180px_1fr] lg:gap-6">
                                  <label className="flex items-start gap-2 pt-2 text-sm font-medium text-gray-800">
                                    <PermissionCheckbox
                                      checked={submoduleChecked}
                                      indeterminate={submoduleIndeterminate}
                                      onChange={(e) => handleSubmoduleToggle(completeSubmodule, e.target.checked)}
                                      className="mt-0.5"
                                    />
                                    <span>{submodule.name}</span>
                                  </label>

                                  <div className="grid gap-2 rounded border p-2 sm:grid-cols-2 xl:grid-cols-3">
                                    {submodule.permissions.map((perm) => (
                                      <label key={perm.id} className="flex items-start gap-2 rounded px-1 py-0.5 hover:bg-gray-50">
                                        <input type="checkbox" checked={selectedPermissions.includes(perm.id)} onChange={() => handlePermissionToggle(perm.id)} className="mt-0.5" />
                                        <span className="text-xs text-gray-700">{perm.name}</span>
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}

                {Object.keys(filteredPermissionModules).length === 0 && (
                  <div className="rounded-md border border-dashed px-4 py-8 text-center">
                    <p className="text-sm font-medium text-gray-700">No permissions found</p>
                    <p className="mt-1 text-xs text-gray-500">Try a different module or permission name.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="mt-6">
            <CancelButton type="button" onClick={closeRoleModal}>
              Cancel
            </CancelButton>
            {(editingRole?.id ? canEditRole : canCreateRole) ? (
              <SaveButton type="button" onClick={saveRole} className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
                {editingRole?.id ? 'Update Role' : 'Create Role'}
              </SaveButton>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
    </>
  );
}
