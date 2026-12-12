import { ROLE_OPTIONS, roleLabel } from '@oakestra/dashboard-sdk';
import { Badge, Fact, FactList, SectionCard } from '@oakestra/ui';

/** Same labels and descriptions as the role picker on the Users page, so the wording never drifts. */
export function RolesCard({ roles }: { roles: readonly string[] }) {
  return (
    <SectionCard title="Roles">
      {roles.length === 0 ? (
        <p className="text-muted-foreground text-sm">You have no roles in this organization.</p>
      ) : (
        <FactList labelWidth="lg" className="gap-y-3" data-testid="roles">
          {roles.map((role) => (
            <Fact key={role} label={<Badge variant="secondary">{roleLabel(role)}</Badge>}>
              <span className="text-muted-foreground">
                {ROLE_OPTIONS.find((option) => option.value === role)?.description || '-'}
              </span>
            </Fact>
          ))}
        </FactList>
      )}
    </SectionCard>
  );
}
