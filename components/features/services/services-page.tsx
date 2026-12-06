"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { CsvImportExport } from "@/components/features/shared/csv-import-export";
import {
  ListFilterField,
  ListFiltersCard,
  ListSearchField,
} from "@/components/features/shared/list-filters-card";
import { SearchToolbar } from "@/components/features/shared/search-toolbar";
import { importServicesAction } from "@/lib/csv/actions";
import { Select } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useDeleteConfirm } from "@/components/providers/confirm-dialog-provider";
import { PAGINATION } from "@/constants";
import { apiClient, apiClientPaginated } from "@/lib/api/client";
import { notify } from "@/lib/utils/notify";
import type { PaginatedResult, Service, ServiceCategory } from "@/types";
import { Pencil, Plus, Trash2, Wrench } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type ServiceListItem = Service & {
  category: Pick<ServiceCategory, "id" | "nameEn" | "nameAr" | "slug">;
};

export function ServicesPage() {
  const confirmDelete = useDeleteConfirm();
  const [data, setData] = useState<PaginatedResult<ServiceListItem> | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);

  useEffect(() => {
    setCategoriesLoading(true);
    void apiClientPaginated<ServiceCategory>(
      "/api/admin/service-categories?limit=100&sortOrder=asc",
    )
      .then((result) => setCategories(result.items))
      .catch(() => notify.error("Failed to load service categories"))
      .finally(() => setCategoriesLoading(false));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGINATION.DEFAULT_LIMIT),
      });
      if (search) params.set("search", search);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      const result = await apiClientPaginated<ServiceListItem>(
        `/api/admin/services?${params}`,
      );
      setData(result);
    } catch (error) {
      notify.fromError(error, "Failed to load services");
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(service: ServiceListItem) {
    const confirmed = await confirmDelete(`"${service.nameEn}"`);
    if (!confirmed) return;

    try {
      await apiClient(`/api/admin/services/${service.id}`, { method: "DELETE" });
      notify.success("Service deleted");
      void load();
    } catch (error) {
      notify.fromError(error, "Failed to delete service");
    }
  }

  return (
    <>
      <PageHeader
        title="Services"
        description="Manage IP services offered on the website."
        actions={
          <Link href="/admin/services/new">
            <Button>
              <Plus className="size-4" />
              Add service
            </Button>
          </Link>
        }
      />

      <ListFiltersCard>
        <ListFilterField
          label="Filter by category"
          htmlFor="serviceCategoryFilter"
          className="w-full sm:w-64"
        >
          <Select
            id="serviceCategoryFilter"
            value={categoryFilter}
            disabled={categoriesLoading}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
          >
            <option value="">
              {categoriesLoading ? "Loading categories…" : "All service categories"}
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.nameEn}
              </option>
            ))}
          </Select>
        </ListFilterField>
        <ListSearchField>
          <SearchToolbar
            value={search}
            onChange={(next) => {
              setPage(1);
              setSearch(next);
            }}
            placeholder="Search services…"
          />
        </ListSearchField>
        <CsvImportExport
          exportHref="/admin/services/export"
          importAction={importServicesAction}
          onImported={() => void load()}
        />
      </ListFiltersCard>

      <Card>
        <CardContent className="pt-5">
          {loading ? (
            <p className="py-8 text-center text-sm text-dashboard-text-muted">Loading…</p>
          ) : !data?.items.length ? (
            <EmptyState
              icon={Wrench}
              title="No services"
              description="Create your first service."
              actionLabel="Add service"
              onAction={() => window.location.assign("/admin/services/new")}
            />
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>Name</TH>
                    <TH>Category</TH>
                    <TH>Hero title</TH>
                    <TH className="w-24 text-right">Actions</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.items.map((service) => (
                    <TR key={service.id}>
                      <TD className="font-medium">{service.nameEn}</TD>
                      <TD>{service.category.nameEn}</TD>
                      <TD className="text-dashboard-text-muted">{service.heroTitleEn}</TD>
                      <TD className="text-right">
                        <div className="flex justify-end gap-1">
                          <Link href={`/admin/services/${service.id}/edit`}>
                            <Button variant="ghost" size="icon" aria-label="Edit service">
                              <Pencil className="size-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete service"
                            onClick={() => handleDelete(service)}
                          >
                            <Trash2 className="size-4 text-dashboard-error" />
                          </Button>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              {data.pagination && (
                <Pagination
                  pagination={data.pagination}
                  onPageChange={setPage}
                  className="mt-4"
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
