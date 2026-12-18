<h2>{{ $title }}</h2>

@if(!empty($message))
    <p>{{ $message }}</p>
@endif

<table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; margin: 16px 0;">
    <tr>
        <td style="padding: 8px 0; font-weight: 600;">Task</td>
        <td style="padding: 8px 0;">{{ $task['title'] ?? 'Task' }}</td>
    </tr>
    @if(!empty($task['status']))
        <tr>
            <td style="padding: 8px 0; font-weight: 600;">Status</td>
            <td style="padding: 8px 0;">{{ ucfirst(str_replace('_', ' ', $task['status'])) }}</td>
        </tr>
    @endif
    @if(!empty($task['priority']))
        <tr>
            <td style="padding: 8px 0; font-weight: 600;">Priority</td>
            <td style="padding: 8px 0;">{{ ucfirst(str_replace('_', ' ', $task['priority'])) }}</td>
        </tr>
    @endif
    @if(!empty($task['deadline_at']))
        <tr>
            <td style="padding: 8px 0; font-weight: 600;">Deadline</td>
            <td style="padding: 8px 0;">{{ admin_format_datetime($task['deadline_at']) }}</td>
        </tr>
    @endif
    @if(!empty($actor['name']))
        <tr>
            <td style="padding: 8px 0; font-weight: 600;">Updated by</td>
            <td style="padding: 8px 0;">{{ $actor['name'] }}</td>
        </tr>
    @endif
</table>

@if(!empty($actionUrl))
    <p>
        <a href="{{ $actionUrl }}">Open task</a>
    </p>
@endif
