import { ArrowRight, ImageIcon, Menu, PanelBottom, PanelTop } from 'lucide-react';
import { Link } from 'react-router-dom';

const actionClass = 'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition';

export default function HeaderFooterSettings() {
    return (
        <section className="space-y-5">
            <div>
                <h2 className="text-lg font-semibold text-cGray900 dark:text-white">Header & Footer</h2>
                <p className="mt-1 text-sm text-cTextLightGray">
                    The active theme owns the responsive header layout. Branding and Menu Builder provide its content, while the footer remains fully editable in the visual builder.
                </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <article className="rounded-xl border border-cGray100 bg-white p-5 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <div className="flex items-start gap-4">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-cPrimary600 dark:bg-blue-950/40">
                            <PanelTop size={21} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-semibold text-cGray900 dark:text-white">Site Header</h3>
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Theme controlled</span>
                            </div>
                            <p className="mt-1 text-sm leading-6 text-cTextLightGray">
                                The active theme supplies the stable desktop and mobile layout. Change the main logo in Branding and navigation links in Menu Builder.
                            </p>
                        </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                        <Link to="/admin/settings?tab=branding" className={`${actionClass} bg-cPrimary600 text-white hover:bg-cPrimary700`}>
                            <ImageIcon size={16} />
                            Manage Logo
                        </Link>
                        <Link to="/admin/menu" className={`${actionClass} border border-cGray200 bg-white text-cGray700 hover:bg-cGray50`}>
                            <Menu size={16} />
                            Manage Menu
                        </Link>
                    </div>
                </article>

                <article className="rounded-xl border border-cGray100 bg-white p-5 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <div className="flex items-start gap-4">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-cPrimary600 dark:bg-blue-950/40">
                            <PanelBottom size={21} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <h3 className="font-semibold text-cGray900 dark:text-white">Site Footer</h3>
                            <p className="mt-1 text-sm leading-6 text-cTextLightGray">
                                Build footer rows with sections, columns, branding, menus, contact links, legal content, and any compatible widget.
                            </p>
                        </div>
                    </div>

                    <Link to="/admin/template-builder/site-footer" className={`${actionClass} mt-5 bg-cPrimary600 text-white hover:bg-cPrimary700`}>
                        Edit Site Footer
                        <ArrowRight size={16} />
                    </Link>
                </article>
            </div>
        </section>
    );
}
