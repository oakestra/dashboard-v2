import { canOpenApplication, type Application, type Instance, type Service } from '@oakestra/api';
import { useCurrentUser, usePlatformPath } from '@oakestra/dashboard-sdk';

export interface ServiceAccess {
  /** Undefined while the application list has not arrived. */
  application: Application | undefined;
  /** The page of the instance's service, undefined when it would not open for the viewer. */
  servicePath: string | undefined;
  instancePath: string | undefined;
  /** Whose application it is, when that is why there is no link. */
  owner: string | undefined;
}

/**
 * Where an instance in this package's lists may link to. An Admin sees everyone's instances here,
 * but the applications pages only open for the owner.
 */
export function useServiceAccess(applications: ReadonlyMap<string, Application>) {
  const user = useCurrentUser();
  const applicationPath = usePlatformPath('applications');
  return (service: Service, instance: Instance): ServiceAccess => {
    const application = service.applicationID ? applications.get(service.applicationID) : undefined;
    const allowed = application !== undefined && canOpenApplication(application, user);
    const path = (...rest: (string | number)[]) =>
      allowed ? applicationPath?.(application._id, 'services', service._id, ...rest) : undefined;
    return {
      application,
      servicePath: path(),
      instancePath: path('instances', instance.instance_number),
      owner: allowed ? undefined : application?.userId,
    };
  };
}
