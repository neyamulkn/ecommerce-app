import { BriefcaseBusiness } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import ProjectCard from '../components/ProjectCard';
import ShowcaseCollectionWidget from '../components/ShowcaseCollectionWidget';
import { getProjects } from '../services/businessShowcaseProjectService';

export default function BusinessShowcaseProjects({ data = {}, settings = {}, deviceType }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const limit = Math.max(1, Math.min(Number(data.limit) || 6, 18));
    const params = useMemo(() => ({ per_page: limit, featured: data.featuredOnly === true ? 1 : undefined }), [data.featuredOnly, limit]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        getProjects(params, { signal: controller.signal })
            .then((response) => setItems(response?.data?.items || []))
            .catch((error) => { if (error?.code !== 'ERR_CANCELED') setItems([]); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [params]);

    return <ShowcaseCollectionWidget data={data} settings={settings} deviceType={deviceType} items={items} loading={loading} icon={BriefcaseBusiness} gridClassName="bs-project-grid" defaultColumns={{ desktop: 3, tablet: 2, mobile: 2 }} carousel={settings.displayMode !== 'grid'} defaultSliderArrowPosition="sides" renderItem={(project) => <ProjectCard project={project} compact showDescription={settings.showDescription !== false} showDate={settings.showDate !== false} key={project.id} />} />;
}
