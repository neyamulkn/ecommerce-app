import LayoutTemplateRegion from '@frontend/components/builder/LayoutTemplateRegion';

export default function FrontendFooterRegion(props) {
    return <LayoutTemplateRegion {...props} context="site-footer" as="footer" lazy />;
}
