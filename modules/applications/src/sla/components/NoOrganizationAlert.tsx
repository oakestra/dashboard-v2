import { Alert, AlertDescription } from '@oakestra/ui';

/** Every SLA needs the session's organization as its `customerID`. */
export function NoOrganizationAlert() {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        Your session has no organization, so a service cannot be created.
      </AlertDescription>
    </Alert>
  );
}
