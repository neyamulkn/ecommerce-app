<h2>{{ $title }}</h2>

@if(!empty($message))
    <p>{{ $message }}</p>
@endif

<table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; margin: 16px 0;">
    <tr>
        <td style="padding: 8px 0; font-weight: 600;">Task</td>
        <td style="padding: 8px 0;">{{ $task['title'] ?? 'Task' }}</td>
    </tr>
    @if(!empty($actor['name']))
        <tr>
            <td style="padding: 8px 0; font-weight: 600;">By</td>
            <td style="padding: 8px 0;">{{ $actor['name'] }}</td>
        </tr>
    @endif
    <tr>
        <td style="padding: 8px 0; font-weight: 600;">Type</td>
        <td style="padding: 8px 0;">{{ !empty($comment['is_reply']) ? 'Reply' : 'Comment' }}</td>
    </tr>
</table>

@if(!empty($comment['body']))
    <blockquote style="margin: 16px 0; padding: 12px 16px; border-left: 4px solid #cbd5e1; color: #334155;">
        {!! $comment['body'] !!}
    </blockquote>
@endif

@if(!empty($actionUrl))
    <p>
        <a href="{{ $actionUrl }}">Open discussion</a>
    </p>
@endif
