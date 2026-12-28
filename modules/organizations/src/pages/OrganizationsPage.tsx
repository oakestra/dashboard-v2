import { ROOT_ORGANIZATION_NAME, adminCount, type Organization } from '@oakestra/api';
import {
  organizationsQuery,
  useAddonPath,
  useCurrentUser,
  useListParams,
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
  EmptyState,
  MetaList,
  Page,
  QueryState,
  plural,
  stretchedLinkClassName,
  RowMenu,
  RowMenuItem,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { BuildingIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { useCreateOrganization, useDeleteOrganization } from '../api/mutations';
import { OrganizationNameDialog } from '../components/OrganizationNameDialog';
import { deletionBlock } from '../members';

const searchValue = (organization: Organization) => organization.name;

const SORT_OPTIONS: readonly DataListSortOption<Organization>[] = [
  { value: 'name', label: 'Name', sortValue: (organization) => organization.name },
  {
    value: 'members',
    label: 'Most members',
    sortValue: (organization) => organization.member.length,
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
  const sessionOrganization = useCurrentUser()?.organization;
  const params = useListParams({ defaultPageSize: 12 });
  // In the URL so the command palette can link to it.
  const [newParam, setNewParam] = useSearchParam('new');
  const setCreateOpen = (open: boolean) => setNewParam(open ? '1' : '');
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
            {...params.dataList}
            renderItem={(organization) => (
              <OrganizationCard
                organization={organization}
                href={addonPath(organization._id)}
                menu={
                  // The root organization cannot be deleted (the detail page explains why).
                  organization.name === ROOT_ORGANIZATION_NAME ? null : (
                    <RowMenu label={`Actions for ${organization.name}`}>
                      <RowMenuItem
                        variant="destructive"
                        disabled={deletionBlock(organization, sessionOrganization) !== null}
                        disabledReason={
                          deletionBlock(organization, sessionOrganization) ?? undefined
                        }
                        onSelect={() => setDeleting(organization)}
                      >
                        <Trash2Icon aria-hidden />
                        Delete organization
                      </RowMenuItem>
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

      {/* A link can open this before the list is there, and the taken names come from the list. */}
      {newParam !== '' && !organizations.isPending ? (
        <OrganizationNameDialog
          others={organizations.data ?? []}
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
