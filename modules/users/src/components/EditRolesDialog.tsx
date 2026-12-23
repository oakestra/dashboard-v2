import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@oakestra/ui';
import { useState } from 'react';

import { useUpdateUserRoles } from '../api/mutations';
import { RoleSelect } from './RoleSelect';

interface EditRolesDialogProps {
  username: string;
  /** Undefined for a user outside the organization, whom saving adds to it. */
  initialRoles: readonly string[] | undefined;
  isSelf: boolean;
  /** Returns a reason when the selected roles must not be saved; it is shown and blocks saving. */
  validateRoles: (roles: string[]) => string | null;
  onClose: () => void;
}

/** Mount it per user (`key={username}`) so the selection starts from that user's roles. */
export function EditRolesDialog({
  username,
  initialRoles,
  isSelf,
  validateRoles,
  onClose,
}: EditRolesDialogProps) {
  const [roles, setRoles] = useState<string[]>([...(initialRoles ?? [])]);
  const update = useUpdateUserRoles();
  const adding = initialRoles === undefined;
  const blocked = validateRoles(roles);
  const losesAccess = isSelf && initialRoles?.includes('Admin') && !roles.includes('Admin');

  return (
    <Dialog open onOpenChange={(open) => (!open && !update.isPending ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {adding ? `Add ${username} to your organization` : `Edit roles of ${username}`}
          </DialogTitle>
          <DialogDescription>
            Roles apply to your current organization and take effect at the next login.
          </DialogDescription>
        </DialogHeader>
        <RoleSelect value={roles} onValueChange={setRoles} disabled={update.isPending} />
        {blocked ? (
          <p role="alert" className="text-destructive text-sm">
            {blocked}
          </p>
        ) : losesAccess ? (
          <p role="status" className="text-warning text-sm">
            Without the Admin role you lose access to this page at your next login.
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button
            disabled={update.isPending || blocked !== null}
            onClick={() => update.mutate({ username, roles }, { onSuccess: onClose })}
          >
            {update.isPending ? 'Saving...' : adding ? 'Add to organization' : 'Save roles'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
