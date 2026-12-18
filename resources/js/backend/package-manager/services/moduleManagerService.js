import api from '@backend/api/axios';
import { createPackageManagerService } from './packageManagerService';

const baseUrl = '/module-manager';

export const moduleManagerService = createPackageManagerService('module', {
    sidebarMenus: () => api.get(baseUrl + '/sidebar-menu'),
    pages: () => api.get('/page/list'),
    createSidebarMenu: (payload) => api.post(baseUrl + '/sidebar-menu', payload),
    updateSidebarMenu: (id, payload) => api.put(baseUrl + '/sidebar-menu/' + id, payload),
    deleteSidebarMenu: (id) => api.delete(baseUrl + '/sidebar-menu/' + id),
    reorderSidebarMenus: (groups) => api.put(baseUrl + '/sidebar-menu/reorder', { groups }),
    renameSidebarMenuGroup: (payload) => api.patch(baseUrl + '/sidebar-menu/groups/rename', payload),
    settings: (slug) => api.get(baseUrl + '/' + slug + '/settings'),
    updateSettings: (slug, settings) => api.put(baseUrl + '/' + slug + '/settings', { settings }),
});
