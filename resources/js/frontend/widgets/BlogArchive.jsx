import BlogListPage from '../pages/blog/BlogListPage';

export default function BlogArchive({ data = {}, settings = {} }) {
    return <BlogListPage data={data} settings={settings} embedded />;
}
