import { usePlatformPath } from '@oakestra/dashboard-sdk';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  FieldLabel,
} from '@oakestra/ui';
import { Combobox } from '@oakestra/ui/combobox';
import { UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { RoleSelect } from './RoleSelect';

export interface MemberCandidate {
  id: string;
  name: string;
}

interface MemberDialogProps {
  title: string;
  description?: string;
  submitLabel: string;
  /** Users that can still be added. Omit when editing an existing member. */
  candidates?: readonly MemberCandidate[];
  initialRoles?: readonly string[];
  pending: boolean;
  /** Returns a reason when the selected roles must not be saved; it is shown and blocks saving. */
  validateRoles?: (roles: string[]) => string | null;
  onSubmit: (value: { userId: string | null; roles: string[] }) => void;
  onClose: () => void;
}

/** Add-member and edit-roles in one: the user picker only exists when `candidates` is given. */
export function MemberDialog({
  title,
  description,
  submitLabel,
  candidates,
  initialRoles = [],
  pending,
  validateRoles,
  onSubmit,
  onClose,
}: MemberDialogProps) {
  const [userId, setUserId] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([...initialRoles]);
  const usersPath = usePlatformPath('users');
  const needsUser = candidates !== undefined;
  const blocked = validateRoles?.(roles) ?? null;

  return (
    <Dialog open onOpenChange={(open) => (!open && !pending ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {candidates?.length === 0 ? (
          <EmptyState
            icon={<UsersIcon />}
            title="All users are members"
            description={
              usersPath
                ? 'Every user already belongs to this organization. Create a new user to add more.'
                : 'Every user already belongs to this organization.'
            }
            className="py-6"
            actions={
              usersPath ? (
                <Button asChild variant="outline" onClick={onClose}>
                  <Link to={usersPath()}>Create a user</Link>
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {needsUser && candidates.length > 0 ? (
          <Field>
            <FieldLabel htmlFor="member-user">User</FieldLabel>
            <Combobox
              id="member-user"
              label="User"
              placeholder="Select a user"
              emptyText="No such user"
              options={candidates.map(({ id, name }) => ({ value: id, label: name }))}
              value={userId}
              onValueChange={setUserId}
            />
          </Field>
        ) : null}
        {candidates?.length === 0 ? null : (
          <RoleSelect value={roles} onValueChange={setRoles} disabled={pending} />
        )}
        {blocked ? (
          <p role="alert" className="text-destructive text-sm">
            {blocked}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending || blocked !== null || (needsUser && userId === null)}
            onClick={() => onSubmit({ userId, roles })}
          >
            {pending ? 'Saving...' : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
