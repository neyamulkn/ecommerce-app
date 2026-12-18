<?php

use Illuminate\Support\Facades\Route;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementDashboardController;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementMetaController;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementReportController;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementTaskCommentController;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementTaskController;
use Modules\TaskManagement\Http\Controllers\Admin\TaskManagementTaskReminderController;

Route::prefix('task-management')
    ->middleware('role.permission:task-management-reports')
    ->group(function (): void {
        Route::get('/reports', TaskManagementReportController::class);
        Route::get('/reports/staff-performance', [TaskManagementReportController::class, 'staffOverview']);
        Route::get('/reports/staff-performance/{staff}', [TaskManagementReportController::class, 'staffPerformance']);
    });

Route::prefix('task-management')
    ->middleware('role.permission:task-management-tasks,task-management-tasks-manage')
    ->group(function (): void {
        Route::get('/dashboard', TaskManagementDashboardController::class);
        Route::get('/meta', TaskManagementMetaController::class);
    });

Route::prefix('task-management/tasks/{task}/comments')
    ->group(function (): void {
        Route::get('/', [TaskManagementTaskCommentController::class, 'index']);
        Route::post('/', [TaskManagementTaskCommentController::class, 'store'])
            ->middleware('role.permission:task-management-tasks-comments');
        Route::match(['put', 'post'], '/{comment}', [TaskManagementTaskCommentController::class, 'update'])
            ->middleware('role.permission:task-management-tasks-comments');
        Route::post('/{comment}/pin', [TaskManagementTaskCommentController::class, 'pin'])
            ->middleware('role.permission:task-management-tasks-comments');
        Route::delete('/{comment}', [TaskManagementTaskCommentController::class, 'destroy'])
            ->middleware('role.permission:task-management-tasks-comments');
    });

Route::prefix('task-management/tasks/{task}/reminders')
    ->group(function (): void {
        Route::get('/', [TaskManagementTaskReminderController::class, 'index'])
            ->middleware('role.permission:task-management-tasks,task-management-tasks-manage');
        Route::post('/', [TaskManagementTaskReminderController::class, 'store'])
            ->middleware('role.permission:task-management-tasks-reminders');
        Route::match(['put', 'post'], '/{reminder}', [TaskManagementTaskReminderController::class, 'update'])
            ->middleware('role.permission:task-management-tasks-reminders');
        Route::delete('/{reminder}', [TaskManagementTaskReminderController::class, 'destroy'])
            ->middleware('role.permission:task-management-tasks-reminders');
    });

Route::prefix('task-management/tasks')
    ->group(function (): void {
        Route::get('/', [TaskManagementTaskController::class, 'index']);
        Route::post('/', [TaskManagementTaskController::class, 'store']);
        Route::post('/reorder', [TaskManagementTaskController::class, 'reorder']);
        Route::post('/bulk-actions', [TaskManagementTaskController::class, 'bulkAction']);
        Route::post('/{task}/subtasks', [TaskManagementTaskController::class, 'storeSubtask'])
            ->middleware('role.permission:task-management-tasks-subtasks');
        Route::match(['put', 'post'], '/{task}/subtasks/{subtask}', [TaskManagementTaskController::class, 'updateSubtask']);
        Route::delete('/{task}/subtasks/{subtask}', [TaskManagementTaskController::class, 'destroySubtask'])
            ->middleware('role.permission:task-management-tasks-subtasks');
        Route::get('/{task}', [TaskManagementTaskController::class, 'show']);
        Route::match(['put', 'post'], '/{task}', [TaskManagementTaskController::class, 'update']);
        Route::delete('/{task}', [TaskManagementTaskController::class, 'destroy']);
        Route::post('/{task}/assign', [TaskManagementTaskController::class, 'assign']);
        Route::post('/{task}/watchers', [TaskManagementTaskController::class, 'watchers']);
        Route::post('/{task}/watch', [TaskManagementTaskController::class, 'watch']);
        Route::post('/{task}/unwatch', [TaskManagementTaskController::class, 'unwatch']);
        Route::post('/{task}/complete', [TaskManagementTaskController::class, 'complete']);
        Route::post('/{task}/reopen', [TaskManagementTaskController::class, 'reopen']);
        Route::post('/{task}/archive', [TaskManagementTaskController::class, 'archive']);
    });
