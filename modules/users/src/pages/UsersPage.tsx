import { ROOT_ORGANIZATION_NAME, lastAdminBlock } from '@oakestra/api';
import {
  ROLE_OPTIONS,
  organizationsQuery,
  roleLabel,
  useCurrentUser,
  useListParams,
  useOakestraApi,
  useSearchParam,
  usersQuery,
} from '@oakestra/dashboard-sdk';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  ConfirmDialog,
  DropdownMenuSeparator,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  Page,
  QueryState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  QueryErrorAlert,
  formatDate,
  focusRingClassName,
  formatDateTime,
  parseLegacyDate,
  RowMenu,
  RowMenuItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  initials,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, Trash2Icon, UsersIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { useDeleteUser } from '../api/mutations';
import { CreateUserDialog } from '../components/CreateUserDialog';
import { EditRolesDialog } from '../components/EditRolesDialog';

interface UserRow {
  id: string;
  name: string;
  email: string;
  /** Roles in the session's organization, undefined for a user who is not in it. */
  roles: readonly string[] | undefined;
  /** Raw backend string, shown as is when it cannot be parsed. */
  createdRaw: string;
  created: Date | undefined;
}

/**
 * How many role badges fit beside the name in a list of medium width; the rest is a "+N" with the
 * names in a tooltip. Narrow lists put the roles on their own line, wide ones show all.
 */
const COMPACT_ROLE_LIMIT = 2;

const ALL_ROLES = 'all';

const searchValue = (row: UserRow) =>
  [row.name, row.email, ...(row.roles ?? []).map(roleLabel)].join(' ');

const createdTime = (row: UserRow) => row.created?.getTime() ?? 0;

const SORT_OPTIONS: readonly DataListSortOption<UserRow>[] = [
  { value: 'name', label: 'Name', sortValue: (row) => row.name },
  { value: 'email', label: 'Email', sortValue: (row) => row.email },
  { value: 'newest', label: 'Newest first', sortValue: createdTime, desc: true },
  { value: 'oldest', label: 'Oldest first', sortValue: createdTime },
];

function UserRoles({ roles, rolesKnown }: { roles: UserRow['roles']; rolesKnown: boolean }) {
  if (roles === undefined) {
    return (
      <span className="text-muted-foreground text-sm">
        {rolesKnown ? 'Not in this organization' : 'Roles unknown'}
      </span>
    );
  }
  if (roles.length === 0) return <span className="text-muted-foreground text-sm">No roles</span>;
  const hidden = roles.slice(COMPACT_ROLE_LIMIT);
  return (
    <>
      {roles.map((role, index) => (
        <Badge
          key={role}
          variant="secondary"
          className={
            index < COMPACT_ROLE_LIMIT ? undefined : '@2xl/users:hidden @4xl/users:inline-flex'
          }
        >
          {roleLabel(role)}
        </Badge>
      ))}
      {hidden.length > 0 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Focusable so keyboard users can reach the hidden role names. */}
            <Badge
              variant="secondary"
              tabIndex={0}
              className={`${focusRingClassName} hidden @2xl/users:inline-flex @4xl/users:hidden`}
            >
              +{hidden.length}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>{hidden.map(roleLabel).join(', ')}</TooltipContent>
        </Tooltip>
      ) : null}
    </>
  );
}

function UserItem({
  user,
  isSelf,
  rolesKnown,
  menu,
}: {
  user: UserRow;
  isSelf: boolean;
  rolesKnown: boolean;
  menu: ReactNode;
}) {
  return (
    <Item className="min-h-18 rounded-none py-3 @2xl/users:flex-nowrap">
      <ItemMedia>
        <Avatar aria-hidden>
          <AvatarFallback className="text-xs font-medium">{initials(user.name)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          <span className="truncate">{user.name}</span>
          {isSelf ? <Badge variant="neutral">You</Badge> : null}
        </ItemTitle>
        {user.email ? (
          <ItemDescription className="line-clamp-1">{user.email}</ItemDescription>
        ) : null}
      </ItemContent>
      {/* In a narrow list the roles take a line of their own, lined up with the name. */}
      <div className="order-last flex basis-full flex-wrap items-center gap-1 pl-12 @2xl/users:order-none @2xl/users:basis-auto @2xl/users:justify-end @2xl/users:pl-0">
        <UserRoles roles={user.roles} rolesKnown={rolesKnown} />
      </div>
      <div className="text-muted-foreground hidden w-24 shrink-0 text-right text-sm @3xl/users:block">
        {user.created ? (
          <time dateTime={user.created.toISOString()} title={formatDateTime(user.created)}>
            {formatDate(user.created)}
          </time>
        ) : (
          user.createdRaw || '-'
        )}
      </div>
      <ItemActions>{menu}</ItemActions>
    </Item>
  );
}

export function UsersPage() {
  const api = useOakestraApi();
  const me = useCurrentUser()!;

  // `/users/` lists everybody but has no roles; the organizations hold the roles of their members.
  const primary = useQuery(usersQuery(api));
  const organizations = useQuery(organizationsQuery(api));
  const organization = organizations.data?.find((candidate) => candidate._id === me.organization);
  const root = organizations.data?.find((candidate) => candidate.name === ROOT_ORGANIZATION_NAME);
  // The role editor starts from the listed roles and saves the full set, so opening it before
  // they are known would overwrite them with just the new selection.
  const rolesKnown = organization !== undefined;

  const list = useListParams({ filters: ['role'] });
  const roleFilter = list.filters.role.value;
  const setRoleFilter = list.filters.role.onValueChange;

  // In the URL so the command palette can link to it.
  const [newParam, setNewParam] = useSearchParam('new');
  const setCreateOpen = (open: boolean) => setNewParam(open ? '1' : '');
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState<UserRow | null>(null);
  const remove = useDeleteUser();

  const rows = useMemo<UserRow[]>(() => {
    const rolesById = new Map(organization?.member.map((member) => [member.user_id, member.roles]));
    return (primary.data ?? []).map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      roles: rolesById.get(user._id),
      createdRaw: user.created_at ?? '',
      created: parseLegacyDate(user.created_at),
    }));
  }, [primary.data, organization]);

  const filtered = useMemo(
    () => (roleFilter === null ? rows : rows.filter((row) => row.roles?.includes(roleFilter))),
    [rows, roleFilter],
  );

  return (
    <Page
      title="Users"
      actions={
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon aria-hidden />
          Create user
        </Button>
      }
    >
      {organizations.isError && organizations.data === undefined ? (
        <QueryErrorAlert
          title="Could not load the roles"
          error={organizations.error}
          onRetry={() => void organizations.refetch()}
        />
      ) : null}

      <QueryState query={primary} errorTitle="Could not load the users" skeleton="list">
        {() => (
          <div className="@container/users">
            <DataList
              label="Users"
              noun="user"
              data={filtered}
              getRowId={(row) => row.id}
              searchValue={searchValue}
              sortOptions={SORT_OPTIONS}
              searchPlaceholder="Search users"
              {...list.dataList}
              renderItem={(row) => {
                const isSelf = row.name === me.username;
                // Deleting an account also ends its membership in the root organization.
                const deleteBlock = root ? lastAdminBlock(root, row.id, []) : null;
                return (
                  <UserItem
                    user={row}
                    isSelf={isSelf}
                    rolesKnown={rolesKnown}
                    menu={
                      <RowMenu label={`Actions for ${row.name}`}>
                        <RowMenuItem
                          disabled={!rolesKnown}
                          disabledReason="Roles could not be loaded"
                          onSelect={() => setEditing(row)}
                        >
                          <PencilIcon aria-hidden />
                          {rolesKnown && row.roles === undefined
                            ? 'Add to organization'
                            : 'Edit roles'}
                        </RowMenuItem>
                        {/* You cannot delete your own account. */}
                        {isSelf ? null : (
                          <>
                            <DropdownMenuSeparator />
                            <RowMenuItem
                              variant="destructive"
                              disabled={deleteBlock !== null}
                              disabledReason={deleteBlock ?? undefined}
                              onSelect={() => setDeleting(row)}
                            >
                              <Trash2Icon aria-hidden />
                              Delete user
                            </RowMenuItem>
                          </>
                        )}
                      </RowMenu>
                    }
                  />
                );
              }}
              emptyState={
                rows.length > 0 ? (
                  <EmptyState
                    icon={<UsersIcon />}
                    title="No users with this role"
                    description="Nobody in your organization has this role yet."
                    actions={
                      <Button variant="outline" onClick={() => setRoleFilter(null)}>
                        Clear filter
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<UsersIcon />}
                    title="No users yet"
                    description="Create the first account for your organization."
                    actions={
                      <Button onClick={() => setCreateOpen(true)}>
                        <PlusIcon aria-hidden />
                        Create user
                      </Button>
                    }
                  />
                )
              }
              toolbar={
                <Select
                  value={roleFilter ?? ALL_ROLES}
                  onValueChange={(value) => setRoleFilter(value === ALL_ROLES ? null : value)}
                >
                  <SelectTrigger aria-label="Filter by role" className="w-44 sm:w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_ROLES}>All roles</SelectItem>
                    {ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
          </div>
        )}
      </QueryState>

      <CreateUserDialog open={newParam !== ''} onOpenChange={setCreateOpen} />
      {editing ? (
        <EditRolesDialog
          key={editing.id}
          username={editing.name}
          initialRoles={editing.roles}
          isSelf={editing.name === me.username}
          validateRoles={(roles) =>
            organization ? lastAdminBlock(organization, editing.id, roles) : null
          }
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? 'user'}?`}
        description="The account and its memberships are removed. This cannot be undone."
        confirmLabel="Delete user"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting && deleting.name !== me.username) {
            remove.mutate(deleting.name, { onSettled: () => setDeleting(null) });
          }
        }}
      />
    </Page>
  );
}
