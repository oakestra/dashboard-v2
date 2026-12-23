import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';

/** Says whether something on the page has unsaved changes. */
export interface LeaveGuardRecorder {
  readonly active: boolean;
  /** Counts one more guard until the returned function runs. */
  register(): () => void;
}

export function createLeaveGuard(): LeaveGuardRecorder {
  let count = 0;
  return {
    get active() {
      return count > 0;
    },
    register: () => {
      count += 1;
      return () => {
        count -= 1;
      };
    },
  };
}

// Optional: without the package nothing on the page reads the page chrome, and if it is installed
// but does not load, the component's own import of it says so. Awaited here because rendering has to
// stay synchronous. oakestraAddon() has Vitest inline both packages, or this would be another copy
// of @oakestra/ui than the one the components read their contexts from.
//
// Not a peer dependency, not even an optional one: Module Federation loads every shared entry of a
// package that the SDK's package.json names, so the first page would wait for Recharts.
const ui = await import('@oakestra/ui').catch(() => null);

/** The shell's link: `aria-current` from the router, unless the caller sets it. */
function RouterLink({
  href,
  end,
  ...props
}: ComponentProps<'a'> & { href: string; end?: boolean }) {
  if (props['aria-current'] !== undefined) return <Link to={href} {...props} />;
  return <NavLink to={href} end={end} {...props} />;
}

/** What the shell lends to `@oakestra/ui`: the router's link and the leave guard. */
export function TestPageChrome({
  leaveGuard,
  children,
}: {
  leaveGuard: LeaveGuardRecorder;
  children: ReactNode;
}) {
  // Per host, so that a page still mounted from another render does not count.
  const [Guard] = useState(
    () =>
      function TestLeaveGuard({ when }: { when: boolean }) {
        useEffect(() => (when ? leaveGuard.register() : undefined), [when]);
        return null;
      },
  );
  if (!ui) return children;
  return (
    <ui.PageChromeProvider Link={RouterLink} UnsavedChangesGuard={Guard}>
      {children}
    </ui.PageChromeProvider>
  );
}
