import { Layers3, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import PageTitle from "@backend/components/PageTitle";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import EcommerceRecordViewDialog from "../../components/common/EcommerceRecordViewDialog";
import { ecommerceCollectionService } from "../../services/ecommerceCollectionService";

const base = "/admin/ecommerce/collections";
const initialFilters = { search: "", mode: "", visibility: "", status: "", per_page: 15 };

export default function EcommerceCollections() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(initialFilters);
    const [query, setQuery] = useState(initialFilters);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const [viewingCollection, setViewingCollection] = useState(null);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        ecommerceCollectionService
            .list({ ...query, page })
            .then(({ data }) => {
                if (active) setResult(data.data);
            })
            .catch(() => {
                if (active) setError("Unable to load product collections.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [query, page, revision]);

    const applyFilters = (next = filters) => {
        setQuery({ ...next });
        setPage(1);
    };
    const resetFilters = () => {
        setFilters(initialFilters);
        applyFilters(initialFilters);
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 15 };
        setFilters(next);
        applyFilters(next);
    };

    const remove = async (collection) => {
        const accepted = await confirm.configAlertModal({
            title: "Remove collection?",
            message: `Remove “${collection.name}”? Products will not be deleted.`,
            confirmText: "Remove",
            type: "danger",
        });
        if (!accepted) return;

        try {
            await ecommerceCollectionService.remove(collection.id);
            toastNotify.success("Collection removed.");
            setRevision((current) => current + 1);
        } catch (requestError) {
            toastNotify.error(
                requestError.response?.data?.message || "Unable to remove collection."
            );
        } finally {
            confirm.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Product Collections" />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Product Collections</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Reusable product groups for storefront sections, coupons and future offers.
                    </p>
                </div>
                {can("ecommerce-collections-create") ? (
                    <AddButton asChild>
                        <Link to={`${base}/create`}>Create Collection</Link>
                    </AddButton>
                ) : null}
            </div>

            <div>
                <DataTableFilters
                    variant="dropdown"
                    title={
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                <Layers3 className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold text-slate-800">
                                    Collection List
                                </p>
                                <p className="text-xs font-normal text-slate-500">
                                    Reusable product groups
                                </p>
                            </div>
                        </div>
                    }
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onSearch={applyFilters}
                    onReset={resetFilters}
                    debounceMs={500}
                    fields={[
                        {
                            name: "search",
                            type: "search",
                            placeholder: "Search collection name or slug…",
                            showInToolbar: true,
                        },
                        {
                            name: "mode",
                            label: "Collection type",
                            type: "select",
                            options: [
                                { value: "manual", label: "Manual" },
                                { value: "dynamic", label: "Dynamic" },
                            ],
                        },
                        {
                            name: "visibility",
                            label: "Visibility",
                            type: "select",
                            options: [
                                { value: "public", label: "Public" },
                                { value: "internal", label: "Internal" },
                            ],
                        },
                        {
                            name: "status",
                            label: "Status",
                            type: "select",
                            options: [
                                { value: "active", label: "Active" },
                                { value: "inactive", label: "Inactive" },
                            ],
                        },
                    ]}
                />

                {error ? (
                    <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                        {error}{" "}
                        <button
                            type="button"
                            title="Retry loading collections"
                            className="underline"
                            onClick={() => setRevision((current) => current + 1)}
                        >
                            Retry
                        </button>
                    </div>
                ) : null}

                <DataTable
                    className="rounded-b-xl rounded-t-none"
                    columns={[
                        "Collection",
                        "Type",
                        "Products",
                        "Visibility",
                        "Status",
                        {
                            key: "actions",
                            label: "Actions",
                            width: "150px",
                            className: "text-center",
                        },
                    ]}
                    data={loading ? [] : result.items}
                    loading={loading}
                    notFoundMessage="No product collections found."
                    renderRow={(collection) => (
                        <tr key={collection.id} className="border-t border-slate-100">
                            <td className="p-4">
                                <div className="flex items-center gap-3">
                                    <span className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                        <Layers3 size={19} />
                                    </span>
                                    <div>
                                        <strong className="text-slate-900">
                                            {collection.name}
                                        </strong>
                                        <p className="text-xs text-slate-500">/{collection.slug}</p>
                                    </div>
                                </div>
                            </td>
                            <td className="p-4 capitalize">{collection.mode}</td>
                            <td className="p-4">
                                {collection.mode === "manual"
                                    ? (collection.products_count ?? 0)
                                    : "Rule matched"}
                            </td>
                            <td className="p-4 capitalize">{collection.visibility}</td>
                            <td className="p-4">
                                <span
                                    className={
                                        collection.status === "active"
                                            ? "text-emerald-600"
                                            : "text-slate-500"
                                    }
                                >
                                    {collection.status === "active" ? "Active" : "Inactive"}
                                </span>
                            </td>
                            <td className="p-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                    <TableViewButton
                                        type="button"
                                        title="View collection details"
                                        onClick={() => setViewingCollection(collection)}
                                    >
                                        View
                                    </TableViewButton>
                                    {can("ecommerce-collections-edit") ||
                                    can("ecommerce-collections-delete") ? (
                                        <CommonListDropdown
                                            button={<TableMoreButton title="More actions" />}
                                            position="bottom"
                                            width="w-[170px]"
                                            items={[
                                                can("ecommerce-collections-edit") && {
                                                    label: "Edit",
                                                    iconComponent: <Pencil size={15} />,
                                                    href: `${base}/${collection.id}/edit`,
                                                    target: "_self",
                                                },
                                                can("ecommerce-collections-delete") && {
                                                    label: "Delete",
                                                    iconComponent: <Trash2 size={15} />,
                                                    onClick: () => remove(collection),
                                                    isRed: true,
                                                },
                                            ]}
                                        />
                                    ) : null}
                                </div>
                            </td>
                        </tr>
                    )}
                    footer={
                        <DataTablePagination
                            meta={result.meta}
                            page={page}
                            setPage={setPage}
                            loading={loading}
                            perPage={filters.per_page}
                            onPerPageChange={changePerPage}
                        />
                    }
                />
            </div>
            <EcommerceRecordViewDialog
                open={Boolean(viewingCollection)}
                onOpenChange={(open) => !open && setViewingCollection(null)}
                title={viewingCollection?.name || "Collection details"}
                subtitle={viewingCollection ? `/${viewingCollection.slug}` : ""}
                fields={
                    viewingCollection
                        ? [
                              { label: "Type", value: viewingCollection.mode },
                              {
                                  label: "Products",
                                  value:
                                      viewingCollection.mode === "manual"
                                          ? (viewingCollection.products_count ?? 0)
                                          : "Rule matched",
                              },
                              { label: "Visibility", value: viewingCollection.visibility },
                              { label: "Status", value: viewingCollection.status },
                          ]
                        : []
                }
            />
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
