import { lazy } from 'react';
// Owner: Agent C2. Health Community (7th layer) — exports an ARRAY of <Route> elements rooted at /community.
// Portals link here with ?as=pt|doc|ph|sup|par so the community knows who you are.
import { Route } from 'react-router-dom';
import Feed, { QA } from './Feed';
import Groups, { GroupPage } from './Groups';
import { Blood, Alerts, Events, Articles, ArticlePage } from './Help';
import { Circles, CirclePage } from './Circle';
import { AcademyHome } from '../../ui/LearnHub';
import { useStore } from '../../mock/store';
import { who } from './lib';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const CommunityLayout = lazy(() => import('./Layout'));
const PostDetail = lazy(() => import('./PostDetail'));
const Find = lazy(() => import('./Find'));
const Me = lazy(() => import('./Me'));
const Demand = lazy(() => import('./Demand'));
const Safety = lazy(() => import('./Safety'));
const Top = lazy(() => import('./Top'));
const Profile = lazy(() => import('./Profile'));

/** The Academy as the community identity sees it (certificate in that person's name). */
function CommunityAcademy() {
    const st = useStore();
    return <AcademyHome learnerName={st.com_me ? who(st.com_me, st).name : undefined} />;
}

export const communityRoutes = [
    <Route key="community" path="/community" element={<CommunityLayout />}>
        <Route index element={<Feed />} />
        <Route path="qa" element={<QA />} />
        <Route path="post/:id" element={<PostDetail />} />
        <Route path="find" element={<Find />} />
        <Route path="groups" element={<Groups />} />
        <Route path="groups/:id" element={<GroupPage />} />
        <Route path="me" element={<Me />} />
        <Route path="u/:key" element={<Profile />} />
        <Route path="blood" element={<Blood />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="events" element={<Events />} />
        <Route path="articles" element={<Articles />} />
        <Route path="articles/:id" element={<ArticlePage />} />
        <Route path="circles" element={<Circles />} />
        <Route path="circles/:id" element={<CirclePage />} />
        <Route path="demand" element={<Demand />} />
        <Route path="safety" element={<Safety />} />
        <Route path="top" element={<Top />} />
        <Route path="learn" element={<CommunityAcademy />} />
    </Route>,
];
