import { Edit, ExternalLink, Paintbrush, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

import api from "@backend/api/axios";
import { StatusSwitch } from "@backend/components/input/toggle";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";

import SkeletonTable from "../components/skeletons/SkeletonTable";
import { useTranslate } from "../contexts/BackendTranslationContext";
import AppLink from "../helpers/AppLink";
import useCan from "../hooks/useCan";
import { ROUTES } from "../lib/routes";
import { toastNotify } from "../utils/toast";

export default function PageList() {
    const t = useTranslate();
    const can = useCan();
    const canCreatePage = can("page-create");
    const canEditPage = can("page-edit");
    const canDeletePage = can("page-delete");
    const canChangeStatus = can("page-status");
    const [pages, setPages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get("/page/list")
            .then((res) => setPages(res.data.pages))
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, []);

    const deletePage = async (id) => {
        if (!confirm(t("confirm_delete", "Are you sure?"))) return;

        try {
            const res = await api.delete(`/page/delete/${id}`);
            if (res.data.status) {
                toastNotify.success(res.data.message);
                setPages((prev) => prev.filter((p) => p.id !== id));
            }
        } catch {
            toastNotify.error(t("Delete failed"));
        }
    };

    if (error) return <p className="text-red-500">{error}</p>;

    return (
        <>
            <div className="flex flex-col sm:flex-row justify-between items-center pb-4">
                <div>
                    <h2 className="text-lg font-medium">
                        {t("Page Management")}
                    </h2>
                    <p className="mt-1 text-sm text-gray-600">
                        {t(
                            "Manage website pages, content, and visibility settings."
                        )}
                    </p>
                </div>

                {canCreatePage && (
                    <AppLink
                        to={"/page/create"}
                        className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded text-sm"
                    >
                        + {t("Create a page")}
                    </AppLink>
                )}
            </div>

            <div className="rounded border">
                <Table>
                    <TableHeader className="bg-gray-100">
                        <TableRow>
                            <TableHead>{t("Serial Number")}</TableHead>
                            <TableHead>{t("Page Name")}</TableHead>
                            <TableHead>{t("Type")}</TableHead>
                            <TableHead>{t("Is Home")}</TableHead>
                            <TableHead>{t("Status")}</TableHead>
                            <TableHead className="text-center w-[80px]">
                                {t("Actions")}
                            </TableHead>
                        </TableRow>
                    </TableHeader>

            <TableBody className="bg-white">
                {loading ? (
                    <SkeletonTable rows={5} cols={6} actions={4} />
                ) : (
                    <>
                        {pages && pages.map((page, index) => (
                            <TableRow key={page.id} className="hover:bg-gray-50">
                                <TableCell className={'w-8 text-center'}>{index + 1}.</TableCell>
                                <TableCell className="font-medium">
                                    <Link to={`/${page.slug}`} target="_blank">
                                    {page.name} </Link>
                                </TableCell>
                               <TableCell className="px-4 py-3">{page.display_type}</TableCell>
                               <TableCell className="px-4 py-3">
                                    {page.is_home ? (
<span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium text-blue-700">
                                            {t('Home Page')}
                                        </span>
                                    ) : (
<span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                                            {t('Standard Page')}
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell className="px-4 py-3">
                                    <label className="inline-flex cursor-pointer items-center">
                                        <StatusSwitch
                                        status={!!page.status}
                                        id={page.id}
                                        table={'pages'}
                                        setData={setPages}
                                        disabled={!canChangeStatus}
                                        />
                                    </label>
                                </TableCell>
                                <TableCell className="text-right flex items-center justify-end gap-2">
                                    <a href={`/${page.slug}`} target="_blank" className="bg-teal-500 hover:bg-teal-600 text-white py-2  px-3 rounded text-sm">
                                        <ExternalLink size={16} />
                                    </a>
                                    {canEditPage && (<>
                                        <Link to={`${ROUTES.page.edit(page.id)}`} className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-3 rounded text-sm" title="Edit Page">
                                            <Edit size={16} />
                                        </Link>
                                        <Link to={`${ROUTES.page.builderEdit(page.id)}`} className="bg-indigo-500 hover:bg-indigo-600 text-white py-2 px-3 rounded text-sm" title="Template Builder">
                                            <Paintbrush size={16} />
                                        </Link>
                                    </>)}
                                    {canDeletePage && (
                                      <Button

                                        title={page.is_home ? t('Cannot delete homepage') : page.is_system ? t('Required by a module and cannot be deleted') : t('Delete page')}
                                        onClick={() => deletePage(page.id)}
                                        className="bg-red-500 hover:bg-red-600 text-white px-3 h-8 mr-2 rounded cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                                        disabled={Boolean(page.is_home || page.is_system)}
                                      >
                                        <Trash2 size={16} />
                                      </Button>
                                    )}

                                </TableCell>
                            </TableRow>
                        ))}

                                {pages && pages.length === 0 && (
                                    <TableRow>
                                        <TableCell
                                            colSpan={6}
                                            className="text-center text-gray-500 py-8"
                                        >
                                            {t("No pages found")}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </>
                        )}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}
