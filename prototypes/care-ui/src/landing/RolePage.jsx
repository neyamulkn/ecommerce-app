// Owner: Agent R (was Agent L). Role page (/for/:role) in the homepage's editorial style.
// Shared order: hero (with the phone) → role pains → the role's own signature section → what you get →
// before / now → three steps → cost, data & help → FAQ → other roles. Copy lives in content.js (ROLE_PAGES).

import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { TOUR_FOR_ROLE } from '../tour/scripts';
import { LandingShell, StickyCta, useT } from './parts';
import { ROLE_PAGES, roleByKey } from './content';
import { RoleHero, Pains, Value, Steps, BeforeNow, TrustFacts, RoleFaq, OtherRoles } from './role/Blocks';
import Signature from './role/Signature';
import { Plans, Savings } from './role/Pharmacy';
import { PartnerIncome } from './role/Partner';

/**
 * /for/<x> links that have no role page of their own → where they should land (instead of silently dropping to "/").
 * Plural / English aliases map to the role page (partner and lab have their own pages since 2026-11-17).
 */
const ROLE_REDIRECT = {
    partners: '/for/partner',
    agent: '/for/partner',
    agents: '/for/partner',
    labs: '/for/lab',
    diagnostic: '/for/lab',
    pharmacies: '/for/pharmacy',
    doctors: '/for/doctor',
    patients: '/for/patient',
    suppliers: '/for/supplier',
    provider: '/for/rural',
};

export default function RolePage() {
    const { role } = useParams();
    const page = ROLE_PAGES[role];
    const meta = roleByKey(role);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [role]);

    if (!page || !meta) return <Navigate to={ROLE_REDIRECT[String(role).toLowerCase()] || '/'} replace />;
    const { hero } = page;

    return (
        <LandingShell bottomPad>
            <RoleHero hero={hero} role={role} tour={TOUR_FOR_ROLE[role]} />
            <Pains pains={page.pains} />
            <Signature sig={page.signature} />
            {page.calculator && <Savings />}
            {page.partnerCalc && <PartnerIncome cta={hero.cta} />}
            <Value solo={page.solo} network={page.network} />
            <BeforeNow rows={page.beforeAfter} />
            <Steps steps={page.steps} cta={hero.cta} />
            <TrustFacts trust={page.trust} cta={hero.cta} plans={page.trust.plans ? <Plans cta={hero.cta} /> : null} />
            <RoleFaq items={page.faq} />
            <OtherRoles exclude={role} />
            <RoleStickyCta cta={hero.cta} key={role} />
        </LandingShell>
    );
}

/** Mobile-only: one primary action, shown once the hero has scrolled away. */
function RoleStickyCta({ cta }) {
    const { t } = useT();
    const [show, setShow] = useState(false);
    useEffect(() => {
        const hero = document.getElementById('role-hero');
        if (!hero || typeof IntersectionObserver === 'undefined') return undefined;
        const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting), { threshold: 0 });
        io.observe(hero);
        return () => io.disconnect();
    }, []);
    if (!show) return null;
    return (
        <StickyCta>
            <Link to={cta.to} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 text-[15px] font-semibold text-white">
                <span className="truncate">{t(cta.label)}</span> <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
        </StickyCta>
    );
}
