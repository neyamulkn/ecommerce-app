import { Edit, Lock, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import Avatar from '@/backend/components/common/Avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import api from '@backend/api/axios';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Button } from '@backend/components/ui/button';
import { AddButton, TableViewButton } from '@backend/components/ui/buttons';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@backend/components/ui/table';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import useCan from '@backend/hooks/useCan';
import { ROUTES } from '@backend/lib/routes';
import { useConfirmAlertModalHook, ConfirmAlertModal } from '@backend/modal/ConfirmAlertModal';
import { openStaffFormModal, openStaffPasswordResetModal } from '@backend/pages/user/staffFormModals';
import { toastNotify } from '@backend/utils/toast';

export default function StaffPage() {
  const can = useCan();
  const canAssignRole = can('user-assign-role');
  const canCreateStaff = can('user-create') && canAssignRole;
  const canEditStaff = can('user-edit') && canAssignRole;
  const canDeleteStaff = can('user-delete');
  const canResetPassword = can('user-reset-password');
  const canChangeStatus = can('user-status');
  const [staff, setStaff] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(defaultFilters());
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
    from: 0,
    to: 0,
  });
  const confirmModal = useConfirmAlertModalHook();
  const filterFields = useMemo(() => buildFilterFields(roles), [roles]);

  const fetchStaff = async (
    nextPage = page,
    nextFilters = filters
  ) => {
    setLoading(true);
    try {
      const staffResponse = await api.get('/staff', {
        params: {
          page: nextPage,
          per_page: nextFilters.per_page || undefined,
          search: nextFilters.search || undefined,
          role_id: nextFilters.role_id || undefined,
          status: nextFilters.status || undefined,
        },
      });

      setStaff(staffResponse.data?.data || []);
      setMeta({
        current_page: staffResponse.data?.current_page || 1,
        last_page: staffResponse.data?.last_page || 1,
        total: staffResponse.data?.total || 0,
        from: staffResponse.data?.from || 0,
        to: staffResponse.data?.to || 0,
      });
      setPage(staffResponse.data?.current_page || 1);
    } catch (error) {
      console.error(error);
      toastNotify.error('Failed to load staff');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const rolesResponse = await api.get('/staff/roles');
        setRoles(rolesResponse.data);
      } catch (error) {
        console.error(error);
        toastNotify.error('Failed to load roles');
      }
    };

    if (canCreateStaff || canEditStaff) {
      fetchRoles();
    }
  }, [canCreateStaff, canEditStaff]);

  useEffect(() => {
    fetchStaff(page, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const submitSearch = (nextFilters = filters) => {
    if (page === 1) {
      fetchStaff(1, nextFilters);
      return;
    }

    setPage(1);
  };

  const resetFilters = () => {
    const nextFilters = defaultFilters();

    setFilters(nextFilters);

    if (page === 1) {
      fetchStaff(1, nextFilters);
      return;
    }

    setPage(1);
  };

  const changePerPage = (nextPerPage) => {
    const nextFilters = {
      ...filters,
      per_page: Number(nextPerPage) || 10,
    };

    setFilters(nextFilters);

    if (page === 1) {
      fetchStaff(1, nextFilters);
      return;
    }

    setPage(1);
  };

  const handleRefreshCurrentPage = async () => {
    await fetchStaff(page, filters);
  };

  const getDeleteTargetPage = () => {
    if (staff.length === 1 && meta.current_page > 1) {
      return meta.current_page - 1;
    }

    return meta.current_page;
  };

  useEffect(() => {
    if (!loading && page > meta.last_page && meta.last_page > 0) {
      setPage(meta.last_page);
    }
  }, [loading, meta.last_page, page]);

  const openStaffModal = (staffMember = null) => {
    openStaffFormModal({
      staffMember,
      roles,
      canChangeStatus,
      onSaved: async () => {
        if (staffMember || page === 1) {
          await handleRefreshCurrentPage();
        } else {
          setPage(1);
        }
      },
    });
  };

  const deleteStaff = async (staffMember) => {
    const confirmed = await confirmModal.configAlertModal({
      title: 'Delete Staff',
      message: `Are you sure you want to delete staff "${staffMember.name}"?`,
      type: 'danger',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/staff/delete/${staffMember.id}`);
      const targetPage = getDeleteTargetPage();

      if (targetPage !== page) {
        setPage(targetPage);
      } else {
        await fetchStaff(targetPage, filters);
      }

      toastNotify.success('Staff deleted successfully');
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || 'Delete failed');
    }
    confirmModal.handleAlertClose();
  };

  const openPasswordResetModal = (staffMember) => {
    openStaffPasswordResetModal(staffMember);
  };


  return (
    <>
      <div className="rounded-lg mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Staff List</h1>
            <p className="text-gray-600 mt-1">Manage admin staff members and roles</p>
          </div>

          {canCreateStaff && (
            <AddButton onClick={() => openStaffModal()}>
              Add Staff
            </AddButton>
          )}
        </div>
      </div>

      <DataTableFilters
        title="Staff List"
        variant='dropdown'
        fields={filterFields}
        filters={filters}
        setFilters={setFilters}
        manual={false}
        onSearch={submitSearch}
        onReset={resetFilters}
        debounceMs={500}
      />

      <div className="rounded-b-xl border common-border-color bg-white shadow-sales-report">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>S.N</TableHead>
              <TableHead>Photo</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-gray-500">
                  Loading staff...
                </TableCell>
              </TableRow>
            ) : staff.length ? (
              staff.map((staffMember, index) => (
                <TableRow key={staffMember.id}>
                    <TableCell className={'w-3'}>{index+1}.</TableCell>
                  <TableCell className="w-12">
                    <Avatar
                      name={staffMember.name}
                      imageUrl={staffMember.photo_url}
                      size="md"
                    />
                  </TableCell>
                  <TableCell className="font-medium">
                    <Link
                      to={ROUTES.user.profile(staffMember.id)}
                      className="text-slate-900 transition hover:text-sky-600 hover:underline"
                      title={`View ${staffMember.name} profile`}
                    >
                      {staffMember.name}
                    </Link>
                  </TableCell>
                  <TableCell>{staffMember.email}</TableCell>
                  <TableCell>{staffMember.phone || '-'}</TableCell>
                  <TableCell className="w-32">
                    {staffMember.roles?.map((r) => r.name).join(', ') || 'No Role'}
                  </TableCell>
                  <TableCell className="w-24">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${staffMember.status == 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {staffMember.status == 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </TableCell>
                  <TableCell className="w-10 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={ROUTES.user.profile(staffMember.id)}
                        title={`View ${staffMember.name} profile`}
                      >
                        <TableViewButton>View</TableViewButton>
                      </Link>
                      {(canEditStaff || canResetPassword || canDeleteStaff) && (
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="More staff actions"
                              className="size-9 items-center justify-center rounded-md bg-gray-100 hover:bg-gray-200 hover:text-blue-800"
                            >
                              <DynamicIcon name="MoreVerticalIcon" size={16} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="min-w-36">
                            {canEditStaff && (
                              <DropdownMenuItem onClick={() => openStaffModal(staffMember)}>
                                <Edit size={16} /> Edit
                              </DropdownMenuItem>
                            )}
                            {canResetPassword && (
                              <DropdownMenuItem onClick={() => openPasswordResetModal(staffMember)}>
                                <Lock size={16} /> Password Reset
                              </DropdownMenuItem>
                            )}
                            {canDeleteStaff && (
                              <DropdownMenuItem
                                className="text-red-600 focus:text-red-600 disabled:pointer-events-none disabled:opacity-50"
                                onClick={() => deleteStaff(staffMember)}
                              >
                                <Trash2 className="text-red-600" size={14} /> Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={8} className="p-8 text-center text-gray-500">
                  No staff members found. {canCreateStaff && <button onClick={() => openStaffModal()} className="text-violet-600 hover:underline">Add one now</button>}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <DataTablePagination
          meta={meta}
          page={page}
          setPage={setPage}
          loading={loading}
          perPage={filters.per_page}
          onPerPageChange={changePerPage}
        />
      </div>

      <ConfirmAlertModal
        alertModalContent={confirmModal.alertModalContent}
        handleAlertConfirm={confirmModal.handleAlertConfirm}
        handleAlertClose={confirmModal.handleAlertClose}
      />
    </>
  );
}

function defaultFilters() {
  return {
    search: '',
    role_id: '',
    status: '',
    per_page: 10,
  };
}

function buildFilterFields(roles = []) {
  return [
    {
      name: 'search',
      type: 'search',
      placeholder: 'Search by name, email, username, or phone...',
      showInToolbar: true,
    },
    {
      name: 'role_id',
      type: 'select',

      placeholder: 'All Roles',
      options: roles.map((role) => ({
        value: String(role.id),
        label: role.name,
      })),
    },
    {
      name: 'status',
      type: 'select',

      placeholder: 'All Status',
      options: [
        { value: 'active', label: 'Active' },
        { value: 'inactive', label: 'Inactive' },
      ],
    },
  ];
}
