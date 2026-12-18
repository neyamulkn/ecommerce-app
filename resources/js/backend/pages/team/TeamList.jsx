import { Edit, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import api from '@backend/api/axios';
import { Button } from '@backend/components/ui/button';
import { AddButton } from '@backend/components/ui/buttons';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@backend/components/ui/table';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import useCan from '@backend/hooks/useCan';
import { useConfirmAlertModalHook, ConfirmAlertModal } from '@backend/modal/ConfirmAlertModal';
import { openFormModal } from '@backend/modal/ModalFormProvider';
import { toastNotify } from '@backend/utils/toast';

const MODULE_OPTIONS = [
  { value: 'hrm', label: 'HRM' },
  { value: 'crm', label: 'CRM' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'support-tickets', label: 'Support Tickets' },
  { value: 'task-management', label: 'Task Management' },
  { value: 'marketplace', label: 'Marketplace' },
  { value: 'ecommerce', label: 'Ecommerce' },
];

export default function TeamList() {
  const can = useCan();
  const canCreateTeam = can('team-create');
  const canEditTeam = can('team-edit');
  const canDeleteTeam = can('team-delete');
  const canAssignMembers = can('team-assign-members');
  const [teams, setTeams] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const confirmModal = useConfirmAlertModalHook();

  const fetchTeams = async () => {
    setLoading(true);
    try {
      const response = await api.get('/teams');
      setTeams(response.data?.data || []);
    } catch (error) {
      console.error(error);
      toastNotify.error('Failed to load teams');
    } finally {
      setLoading(false);
    }
  };

  const fetchStaff = async () => {
    try {
      const response = await api.get('/staff', { params: { per_page: 100, status: 'active' } });
      setStaff(response.data?.data || []);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchTeams();
    if (canAssignMembers) {
      fetchStaff();
    }
  }, [canAssignMembers]);

  const openTeamModal = (team = null) => {
    openFormModal({
      mode: team ? 'edit' : 'create',
      title: team ? 'Edit Team' : 'Add Team',
      buttonName: team ? 'Update Team' : 'Create Team',
      maxWidth: 'sm:max-w-2xl',
      formColumns: 2,
      initialData: team ? {
        name: team.name,
        description: team.description || '',
        leader_id: team.leader_id || '',
        branch_name: team.branch_name || '',
        applicable_modules: team.applicable_modules || [],
        is_active: team.is_active === false ? 'inactive' : 'active',
        member_ids: team.members?.map((m) => m.id) || [],
      } : {
        name: '',
        description: '',
        leader_id: '',
        branch_name: '',
        applicable_modules: [],
        is_active: 'active',
        member_ids: [],
      },
      fields: [
        { name: 'name', label: 'Team Name', type: 'text', required: true, placeholder: 'e.g. Order Fulfillment Team', colSpan: 2 },
        { name: 'description', label: 'Description', type: 'textarea', colSpan: 2 },
        ...(canAssignMembers ? [{
          name: 'leader_id',
          label: 'Team Leader',
          type: 'select',
          placeholder: 'Select leader',
          options: staff.map((s) => ({ value: s.id, label: s.name })),
        }] : []),
        { name: 'branch_name', label: 'Branch', type: 'text', placeholder: 'e.g. Head Office' },
        { name: 'applicable_modules', label: 'Applicable Modules', type: 'checkbox', options: MODULE_OPTIONS, colSpan: 2 },
        {
          name: 'is_active',
          label: 'Status',
          type: 'select',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ],
        },
        ...(canAssignMembers ? [{ name: 'member_ids', label: 'Members', type: 'checkbox', options: staff.map((s) => ({ value: s.id, label: s.name })), colSpan: 2 }] : []),
      ],
      onSubmit: async ({ inputValues }) => {
        const payload = {
          name: inputValues.name,
          description: inputValues.description || null,
          ...(canAssignMembers ? {
            leader_id: inputValues.leader_id ? Number(inputValues.leader_id) : null,
          branch_name: inputValues.branch_name || null,
          applicable_modules: inputValues.applicable_modules || [],
          is_active: inputValues.is_active === 'active',
          member_ids: (inputValues.member_ids || []).map(Number),
          } : {}),
        };

        try {
          const response = team
            ? await api.put(`/teams/${team.id}`, payload)
            : await api.post('/teams', payload);

          toastNotify.success(response.data?.message || 'Team saved.');
          await fetchTeams();

          return response;
        } catch (error) {
          toastNotify.error(error.response?.data?.message || 'Save failed');
          throw error;
        }
      },
    });
  };

  const deleteTeam = async (team) => {
    const confirmed = await confirmModal.configAlertModal({
      title: 'Delete Team',
      message: `Are you sure you want to delete team "${team.name}"?`,
      type: 'danger',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/teams/${team.id}`);
      toastNotify.success('Team deleted successfully');
      await fetchTeams();
    } catch (error) {
      toastNotify.error(error.response?.data?.message || 'Delete failed');
    }
    confirmModal.handleAlertClose();
  };

  return (
    <>
      <div className="rounded-lg mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Teams</h1>
            <p className="text-gray-600 mt-1">Group staff by responsibility so modules can assign work to the whole team</p>
          </div>

          {canCreateTeam && <AddButton onClick={() => openTeamModal()}>Add Team</AddButton>}
        </div>
      </div>

      <div className="rounded border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Team</TableHead>
              <TableHead>Leader</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Members</TableHead>
              <TableHead>Applicable Modules</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-gray-500">Loading teams...</TableCell>
              </TableRow>
            ) : teams.length ? (
              teams.map((team) => (
                <TableRow key={team.id}>
                  <TableCell className="font-medium">
                    <div>{team.name}</div>
                    {team.description && <div className="text-xs text-gray-500">{team.description}</div>}
                  </TableCell>
                  <TableCell>{team.leader?.name || '-'}</TableCell>
                  <TableCell>{team.branch_name || '-'}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-sm text-gray-600">
                      <Users size={14} />{team.members?.length || 0}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs text-gray-500">
                    {(team.applicable_modules || []).map((slug) => MODULE_OPTIONS.find((m) => m.value === slug)?.label || slug).join(', ') || '-'}
                  </TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${team.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {team.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </TableCell>
                  <TableCell className="w-10 text-right">
                    {(canEditTeam || canDeleteTeam) && (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" title="More team actions" className="size-9 items-center justify-center rounded-md bg-gray-100 hover:bg-gray-200 hover:text-blue-800">
                            <DynamicIcon name="MoreVerticalIcon" size={16} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-36">
                          {canEditTeam && (
                            <DropdownMenuItem onClick={() => openTeamModal(team)}>
                              <Edit size={16} /> Edit
                            </DropdownMenuItem>
                          )}
                          {canDeleteTeam && (
                            <DropdownMenuItem
                              className="text-red-600 focus:text-red-600 disabled:pointer-events-none disabled:opacity-50"
                              onClick={() => deleteTeam(team)}
                            >
                              <Trash2 className="text-red-600" size={14} /> Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="p-8 text-center text-gray-500">
                  No teams found. {canCreateTeam && <button onClick={() => openTeamModal()} className="text-violet-600 hover:underline">Add one now</button>}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <ConfirmAlertModal
        alertModalContent={confirmModal.alertModalContent}
        handleAlertConfirm={confirmModal.handleAlertConfirm}
        handleAlertClose={confirmModal.handleAlertClose}
      />
    </>
  );
}
