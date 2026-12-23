export { SDK_VERSION } from './version';
export type { CurrentUser, KnownRole, Notify, NotifyOptions, OakestraApi, Role } from './types';
export {
  EXTENSION_POINT_IDS,
  type ApplicationContext,
  type ClusterContext,
  type CommandAction,
  type CommandAddon,
  type CommandContext,
  type CommandDisplay,
  type CommandResult,
  type CommandResultTone,
  type CommandSource,
  type CommandTarget,
  type ContributionBase,
  type Contributions,
  type EmptyContext,
  type ExtensionPointId,
  type ExtensionPoints,
  type IconProps,
  type NavGroup,
  type NavItem,
  type NavSubItem,
  type RenderablePointId,
  type ServiceContext,
  type SlotContext,
  type Tab,
  type Widget,
  type WidgetSize,
} from './extension-points';
export {
  defineAddon,
  type AddonCrumbProps,
  type AddonDefinition,
  type AddonRoute,
  type AddonSettings,
} from './define-addon';
export {
  AddonContext,
  HostContext,
  SlotRendererContext,
  type AddonContextValue,
  type HostContextValue,
  type HostLinks,
} from './context';
export { Slot, type SlotProps, type SlotSource } from './slot';
export { hasAnyRole, ROLE_OPTIONS, roleLabel, type RoleOption } from './permissions';
// A runtime re-export, unlike the type-only uses of @oakestra/api elsewhere in the SDK. Addons
// still never bundle it: they get the SDK, and with it this function, from the shell's singleton.
export { ApiError, describeError, isApiError } from '@oakestra/api';
// The entities the platform queries and `useOakestraApi()` return, so an addon can name them
// without depending on @oakestra/api itself.
export type {
  Application,
  Cluster,
  Instance,
  Organization,
  Service,
  SlaV2,
  User,
} from '@oakestra/api';
export type { AddonApi } from './addon-api';
export {
  isSessionError,
  useAddonClient,
  type AddonClient,
  type EventsOptions,
  type JsonPath,
  type JsonQuery,
  type JsonRequestOptions,
  type JsonResponse,
  type JsonSchemaOptions,
  type ServerEvent,
  type StreamOptions,
} from './addon-client';
export { useAddonEvents, type AddonEvents, type AddonEventsOptions } from './use-addon-events';
export {
  useAddonMutation,
  type AddonMutationOptions,
  type OakestraMutationMeta,
  type OakestraQueryMeta,
} from './mutations';
export {
  addonQueryKey,
  buildAddonPath,
  useAddonApi,
  useAddonBasePath,
  useAddonContext,
  useAddonPath,
  useAddonQueryKey,
  useCurrentUser,
  useFeatureEnabled,
  useHostContext,
  useHostLinks,
  useNotify,
  useOakestraApi,
  usePermissions,
  usePlatformPath,
  type Permissions,
} from './hooks';
export {
  allApplicationsQuery,
  allServicesQuery,
  applicationQuery,
  applicationsQuery,
  CLUSTER_REFETCH_MS,
  clustersQuery,
  organizationsQuery,
  platformQueryKeys,
  profileQuery,
  serviceQuery,
  servicesByApplicationQuery,
  usersQuery,
} from './platform-queries';
export { matchesTokens, readCached, searchTokens } from './command-search';
export { seedFromLists } from './seed-from-lists';
export { invalidateAfterDelete } from './invalidate-after-delete';
export {
  createMemoryPreferenceStore,
  preferenceKey,
  usePreference,
  type PreferenceStore,
} from './preferences';
export { useSearchParam } from './use-search-param';
export { useTabParam } from './use-tab-param';
export type {
  DataPointId,
  DetailAction,
  DetailActionContext,
  DetailActionPointId,
  DetailActionTarget,
  TabPointId,
} from './extension-points';
export {
  ContributionHostContext,
  type ContributionEntry,
  type ContributionHost,
  type ContributionSnapshot,
  type ContributionViewProps,
} from './context';
export { useContributedActions, useContributions, type ContributedAction } from './contributions';
export {
  SlotTabs,
  type SlotTabsComponents,
  type SlotTabsItem,
  type SlotTabsProps,
} from './slot-tabs';
export {
  useListParams,
  type ListDataProps,
  type ListFilterParam,
  type ListPagination,
  type ListParams,
  type ListParamsOptions,
} from './use-list-params';
export type { AddonPathArgs, AddonPathOptions } from './hooks';
