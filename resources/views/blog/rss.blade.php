{!! '<'.'?xml version="1.0" encoding="UTF-8"?>' !!}
<rss version="2.0">
<channel>
    <title>{{ $channel['title'] }}</title>
    <link>{{ url('/blog') }}</link>
    <description>{{ $channel['description'] }}</description>
    <language>{{ str_replace('_', '-', app()->getLocale()) }}</language>
    <lastBuildDate>{{ now()->toRssString() }}</lastBuildDate>
    @foreach ($posts as $post)
    <item>
        <title>{{ $post->title }}</title>
        <link>{{ url('/blog/'.$post->slug) }}</link>
        <guid isPermaLink="true">{{ url('/blog/'.$post->slug) }}</guid>
        <description>{{ $post->excerpt }}</description>
        <pubDate>{{ $post->published_at?->toRssString() }}</pubDate>
        @if ($post->category)<category>{{ $post->category->name }}</category>@endif
    </item>
    @endforeach
</channel>
</rss>
