export default [
    {
        path: "task-management",
        page: "TaskManagementTasks",
        title: "Task Management Tasks",
        permission: "task-management-tasks",
    },
    {
        path: "task-management/tasks",
        page: "TaskManagementTasks",
        title: "Task Management Tasks",
        permission: "task-management-tasks",
    },
    {
        path: "task-management/reports/staff-performance",
        page: "TaskStaffPerformance",
        title: "Task Staff Performance",
        permission: "task-management-reports",
    },
    {
        path: "task-management/reports/staff-performance/:staffId",
        page: "TaskStaffPerformanceDetails",
        title: "Task Staff Performance",
        permission: "task-management-reports",
    },
    {
        path: "task-management/reports",
        page: "TaskManagementReports",
        title: "Task Management Reports",
        permission: "task-management-reports",
    },
    {
        path: "task-management/settings",
        page: "TaskManagementSettings",
        title: "Task Management Settings",
        permission: "task-management-settings",
    },
];
