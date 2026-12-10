import { ROOT_ORGANIZATION_NAME, type Organization } from '@oakestra/api';
import {
  organizationsQuery,
  useAddonPath,
  useOakestraApi,
  useSearchParam,
} from '@oakestra/dashboard-sdk';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardHeader,
  ConfirmDialog,
  DropdownMenuItem,
  EmptyState,
  MetaList,
  Page,
  QueryState,
  plural,
  stretchedLinkClassName,
  RowMenu,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { BuildingIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { useCreateOrganization, useDeleteOrganization } from '../api/mutations';
import { OrganizationNameDialog } from '../components/OrganizationNameDialog';
import { adminCount } from '../members';

const searchValue = (organization: Organization) => organization.name;

const SORT_OPTIONS: readonly DataListSortOption<Organization>[] = [
  { id: 'name', label: 'Name', value: (organization) => organization.name },
  {
    id: 'members',
    label: 'Most members',
    value: (organization) => organization.member.length,
    desc: true,
  },
];

function OrganizationCard({
  organization,
  href,
  menu,
}: {
  organization: Organization;
  href: string;
  menu: ReactNode;
}) {
  return (
    <Card className="hover:bg-accent/50 h-full gap-2 transition-colors">
      <CardHeader className="items-center">
        <div className="flex min-w-0 items-center gap-2">
          <Link to={href} className={`block truncate font-semibold ${stretchedLinkClassName}`}>
            {organization.name}
          </Link>
          {organization.name === ROOT_ORGANIZATION_NAME ? (
            <Badge variant="neutral">Default</Badge>
          ) : null}
        </div>
        {menu ? <CardAction className="relative z-10 self-center">{menu}</CardAction> : null}
      </CardHeader>
      <MetaList size="xs" className="px-5 tabular-nums">
        <span>{plural(organization.member.length, 'member')}</span>
        <span>{plural(adminCount(organization), 'admin')}</span>
      </MetaList>
    </Card>
  );
}

export function OrganizationsPage() {
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const organizations = useQuery(organizationsQuery(api));
  const [search, setSearch] = useSearchParam('q');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<Organization | null>(null);
  const create = useCreateOrganization();
  const remove = useDeleteOrganization();

  return (
    <Page
      title="Organizations"
      actions={
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon aria-hidden />
          Create organization
        </Button>
      }
    >
      <QueryState
        query={organizations}
        errorTitle="Could not load the organizations"
        skeleton="cards"
      >
        {(list) => (
          <DataList
            label="Organizations"
            noun="organization"
            layout="grid"
            data={list}
            getRowId={(row) => row._id}
            searchValue={searchValue}
            sortOptions={SORT_OPTIONS}
            searchPlaceholder="Search organizations"
            globalFilter={search}
            onGlobalFilterChange={setSearch}
            renderItem={(organization) => (
              <OrganizationCard
                organization={organization}
                href={addonPath(organization._id)}
                menu={
                  // The root organization cannot be deleted (the detail page explains why).
                  organization.name === ROOT_ORGANIZATION_NAME ? null : (
                    <RowMenu label={`Actions for ${organization.name}`}>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setDeleting(organization)}
                      >
                        <Trash2Icon aria-hidden />
                        Delete organization
                      </DropdownMenuItem>
                    </RowMenu>
                  )
                }
              />
            )}
            emptyState={
              <EmptyState
                icon={<BuildingIcon />}
                title="No organizations yet"
                description="Organizations group users and give them roles."
                actions={
                  <Button onClick={() => setCreateOpen(true)}>
                    <PlusIcon aria-hidden />
                    Create organization
                  </Button>
                }
              />
            }
          />
        )}
      </QueryState>

      {createOpen ? (
        <OrganizationNameDialog
          title="Create organization"
          description="Members can be added once it exists."
          submitLabel="Create organization"
          pendingLabel="Creating..."
          mutation={create}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? 'organization'}?`}
        description="Its members lose their roles in it. The user accounts stay. This cannot be undone."
        confirmLabel="Delete organization"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting && deleting.name !== ROOT_ORGANIZATION_NAME) {
            remove.mutate(deleting, { onSettled: () => setDeleting(null) });
          }
        }}
      />
    </Page>
  );
}
