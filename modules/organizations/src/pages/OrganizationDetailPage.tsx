import {
  ROOT_ORGANIZATION_NAME,
  adminCount,
  lastAdminBlock,
  type Organization,
  type OrganizationMember,
} from '@oakestra/api';
import {
  organizationsQuery,
  roleLabel,
  useAddonPath,
  useCurrentUser,
  useListParams,
  useOakestraApi,
  usersQuery,
} from '@oakestra/dashboard-sdk';
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  ConfirmDialog,
  DisabledReason,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  NotFoundState,
  Page,
  QueryState,
  plural,
  RowMenu,
  RowMenuItem,
  initials,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, Trash2Icon, UsersIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useDeleteOrganization, useRenameOrganization, useUpdateMembers } from '../api/mutations';
import { MemberDialog } from '../components/MemberDialog';
import { OrganizationNameDialog } from '../components/OrganizationNameDialog';
import { deletionBlock, removalBlock } from '../members';

interface MemberRow extends OrganizationMember {
  name: string | null;
}

const searchValue = (row: MemberRow) =>
  [row.name ?? row.user_id, ...row.roles.map(roleLabel)].join(' ');

const SORT_OPTIONS: readonly DataListSortOption<MemberRow>[] = [
  { value: 'name', label: 'Name', sortValue: (row) => row.name ?? row.user_id },
];

function MemberItem({
  member,
  isSelf,
  menu,
}: {
  member: MemberRow;
  isSelf: boolean;
  menu: ReactNode;
}) {
  return (
    <Item className="rounded-none py-3 @3xl/members:flex-nowrap">
      <ItemMedia>
        <Avatar aria-hidden>
          <AvatarFallback className="text-xs font-medium">
            {member.name === null ? '?' : initials(member.name)}
          </AvatarFallback>
        </Avatar>
      </ItemMedia>
      {member.name === null ? (
        <ItemContent>
          <ItemTitle className="text-muted-foreground">Deleted user</ItemTitle>
          <ItemDescription className="line-clamp-1 font-mono text-xs">
            {member.user_id}
          </ItemDescription>
        </ItemContent>
      ) : (
        <ItemContent>
          <ItemTitle>
            <span className="truncate">{member.name}</span>
            {isSelf ? <Badge variant="neutral">You</Badge> : null}
          </ItemTitle>
        </ItemContent>
      )}
      {/* In a narrow list the roles take a line of their own, lined up with the name. */}
      <div className="order-last flex basis-full flex-wrap items-center gap-1 pl-12 @3xl/members:order-none @3xl/members:basis-auto @3xl/members:justify-end @3xl/members:pl-0">
        {member.roles.length === 0 ? (
          <span className="text-muted-foreground text-sm">No roles</span>
        ) : (
          member.roles.map((role) => (
            <Badge key={role} variant="secondary">
              {roleLabel(role)}
            </Badge>
          ))
        )}
      </div>
      <ItemActions>{menu}</ItemActions>
    </Item>
  );
}

export function OrganizationDetailPage() {
  const { orgId = '' } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const organizations = useQuery(organizationsQuery(api));
  const users = useQuery(usersQuery(api));
  const organization = organizations.data?.find((candidate) => candidate._id === orgId);

  // Data, not success: a failed refetch keeps both lists, and with them the open dialogs.
  if (organization) {
    return (
      <Members
        organization={organization}
        others={organizations.data?.filter((candidate) => candidate !== organization) ?? []}
        users={users.data ?? []}
        usersFailed={users.isError && users.data === undefined}
        usersLoading={users.isPending}
      />
    );
  }
  return (
    <Page title={undefined} fallbackTitle="Organization" loading={organizations.isPending}>
      <QueryState
        query={organizations}
        errorTitle="Could not load the organization"
        skeleton="list"
      >
        {() => (
          <NotFoundState
            title="Organization not found"
            back={{ href: addonPath(), label: 'Back to organizations' }}
          >
            It may have been deleted.
          </NotFoundState>
        )}
      </QueryState>
    </Page>
  );
}

interface MembersProps {
  organization: Organization;
  others: readonly Organization[];
  users: readonly { _id: string; name: string }[];
  usersFailed: boolean;
  usersLoading: boolean;
}

function Members({ organization, others, users, usersFailed, usersLoading }: MembersProps) {
  const updateMembers = useUpdateMembers(organization);
  const rename = useRenameOrganization(organization);
  const me = useCurrentUser();
  const list = useListParams();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<MemberRow | null>(null);
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const addonPath = useAddonPath();
  const remove = useDeleteOrganization();
  const isRoot = organization.name === ROOT_ORGANIZATION_NAME;

  const rows = useMemo<MemberRow[]>(() => {
    const names = new Map(users.map((user) => [user._id, user.name]));
    return organization.member.map((member) => ({
      user_id: member.user_id,
      roles: member.roles,
      name: names.get(member.user_id) ?? null,
    }));
  }, [organization.member, users]);

  const candidates = useMemo(() => {
    const taken = new Set(organization.member.map((member) => member.user_id));
    return users.filter((user) => !taken.has(user._id)).map((u) => ({ id: u._id, name: u.name }));
  }, [organization.member, users]);

  const selfName = me?.username;
  const isSelf = (row: MemberRow) => row.name !== null && row.name === selfName;
  const deleteBlock = deletionBlock(organization, me?.organization);
  const addBlock = usersFailed
    ? 'The user list could not be loaded'
    : usersLoading
      ? 'Loading the users...'
      : undefined;
  const addButton = (
    <DisabledReason reason={addBlock}>
      <Button onClick={() => setAdding(true)} disabled={addBlock !== undefined}>
        <PlusIcon aria-hidden />
        Add member
      </Button>
    </DisabledReason>
  );

  return (
    <Page
      title={organization.name}
      meta={
        <>
          {isRoot ? <Badge variant="neutral">Default</Badge> : null}
          <span className="tabular-nums" data-testid="member-summary">
            {plural(organization.member.length, 'member')}
          </span>
          <span className="tabular-nums">{plural(adminCount(organization), 'admin')}</span>
        </>
      }
      description={
        isRoot
          ? 'Default organization for users who log in without one. It cannot be renamed or deleted.'
          : undefined
      }
      actions={
        <>
          {addButton}
          {isRoot ? null : (
            <>
              <Button variant="outline" onClick={() => setRenaming(true)}>
                <PencilIcon aria-hidden />
                Rename
              </Button>
              <RowMenu label="More actions" size="icon">
                <RowMenuItem
                  variant="destructive"
                  disabled={deleteBlock !== null}
                  disabledReason={deleteBlock ?? undefined}
                  onSelect={() => setDeleting(true)}
                >
                  <Trash2Icon aria-hidden />
                  Delete organization
                </RowMenuItem>
              </RowMenu>
            </>
          )}
        </>
      }
    >
      {usersFailed ? (
        <Alert variant="destructive">
          <AlertDescription>
            The user list could not be loaded, so members show as IDs and none can be added.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="@container/members">
        <DataList
          label="Members"
          noun="member"
          data={rows}
          getRowId={(row) => row.user_id}
          loading={usersLoading}
          searchValue={searchValue}
          sortOptions={SORT_OPTIONS}
          searchPlaceholder="Search members"
          {...list.dataList}
          renderItem={(row) => {
            const removeBlock = removalBlock(organization, row, isSelf(row));
            return (
              <MemberItem
                member={row}
                isSelf={isSelf(row)}
                menu={
                  <RowMenu label={`Actions for ${row.name ?? row.user_id}`}>
                    <DropdownMenuItem onSelect={() => setEditing(row)}>
                      <PencilIcon aria-hidden />
                      Edit roles
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <RowMenuItem
                      variant="destructive"
                      disabled={removeBlock !== null}
                      disabledReason={removeBlock ?? undefined}
                      onSelect={() => setRemoving(row)}
                    >
                      <Trash2Icon aria-hidden />
                      Remove member
                    </RowMenuItem>
                  </RowMenu>
                }
              />
            );
          }}
          emptyState={
            <EmptyState
              icon={<UsersIcon />}
              title="No members yet"
              description="Add users to give them roles in this organization."
              actions={addButton}
            />
          }
        />
      </div>

      {renaming ? (
        <OrganizationNameDialog
          title="Rename organization"
          description="Members keep their roles. Users log in with the organization name, so tell them about the new one."
          initialName={organization.name}
          others={others}
          submitLabel="Rename organization"
          pendingLabel="Saving..."
          mutation={rename}
          onClose={() => setRenaming(false)}
        />
      ) : null}
      {adding ? (
        <MemberDialog
          title="Add member"
          description={`Roles apply only inside ${organization.name}.`}
          submitLabel="Add member"
          candidates={candidates}
          pending={updateMembers.isPending}
          onClose={() => setAdding(false)}
          onSubmit={({ userId, roles }) => {
            if (userId === null) return;
            updateMembers.mutate(
              { kind: 'add', userId, roles },
              { onSuccess: () => setAdding(false) },
            );
          }}
        />
      ) : null}
      {editing ? (
        <MemberDialog
          key={editing.user_id}
          title={`Edit roles of ${editing.name ?? editing.user_id}`}
          description={`Roles apply only inside ${organization.name}.`}
          submitLabel="Save roles"
          initialRoles={editing.roles}
          pending={updateMembers.isPending}
          validateRoles={(roles) => lastAdminBlock(organization, editing.user_id, roles)}
          onClose={() => setEditing(null)}
          onSubmit={({ roles }) =>
            updateMembers.mutate(
              { kind: 'set-roles', userId: editing.user_id, roles },
              { onSuccess: () => setEditing(null) },
            )
          }
        />
      ) : null}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${organization.name}?`}
        description="Its members lose their roles in it. The user accounts stay. This cannot be undone."
        confirmLabel="Delete organization"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (isRoot) return;
          remove.mutate(organization, {
            onSuccess: () => void navigate(addonPath()),
            onSettled: () => setDeleting(false),
          });
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={`Remove ${removing?.name ?? 'member'}?`}
        description="The user loses their roles in this organization. The account stays."
        confirmLabel="Remove member"
        destructive
        pending={updateMembers.isPending}
        onConfirm={() => {
          if (!removing) return;
          updateMembers.mutate(
            { kind: 'remove', userId: removing.user_id },
            { onSettled: () => setRemoving(null) },
          );
        }}
      />
    </Page>
  );
}
