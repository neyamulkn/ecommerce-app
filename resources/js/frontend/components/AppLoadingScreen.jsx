import LoadingSkeleton, { HeaderSkeleton } from './LoadingSkeleton';

export default function AppLoadingScreen({ header = false }) {
    return <>{header ? <HeaderSkeleton /> : null}<LoadingSkeleton page /></>;
}
