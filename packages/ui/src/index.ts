// Everything is re-exported from the package root on purpose: Module Federation shares
// `@oakestra/ui` by its bare specifier, so deep imports like `@oakestra/ui/components/button`
// would give every addon its own private copy of the component and its React context.
export { Alert, AlertDescription, AlertTitle, type AlertProps } from './components/alert';
export { Avatar, AvatarFallback, AvatarImage, type AvatarProps } from './components/avatar';
export { Badge, badgeVariants, type BadgeProps } from './components/badge';
export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  type BreadcrumbLinkProps,
} from './components/breadcrumb';
export { Button, buttonVariants, type ButtonProps } from './components/button';
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './components/card';
export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  type DialogContentProps,
  type DialogSize,
  type DialogFooterProps,
} from './components/dialog';
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  type DropdownMenuItemProps,
  type DropdownMenuLabelProps,
  type DropdownMenuSubTriggerProps,
} from './components/dropdown-menu';
export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
  type FieldLegendProps,
  type FieldProps,
  type FieldErrorProps,
} from './components/field';
export { Input } from './components/input';
export { Label } from './components/label';
export { RadioGroup, RadioGroupItem } from './components/radio-group';
export { Separator } from './components/separator';
export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  type SheetContentProps,
  type SheetSize,
  type SheetVariant,
} from './components/sheet';
export { Skeleton } from './components/skeleton';
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './components/table';
export { toast } from './components/sonner';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './components/tooltip';
export {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from './components/accordion';
export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './components/alert-dialog';
export { Checkbox } from './components/checkbox';
export { CheckboxGroup, type CheckboxGroupProps } from './components/checkbox-group';
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/collapsible';
export { ConfirmDialog, type ConfirmDialogProps } from './components/confirm-dialog';
export {
  CollectionSearch,
  useSearchText,
  type CollectionSearchProps,
} from './components/collection-search';
export { DisabledReason, type DisabledReasonProps } from './components/disabled-reason';
export { EmptyState, type EmptyStateProps } from './components/empty-state';
export {
  Fact,
  FactList,
  type FactLabelWidth,
  type FactListLayout,
  type FactListProps,
  type FactProps,
} from './components/fact-list';
export { WidgetFrame, type WidgetFrameProps } from './components/widget-frame';
export { useColorScheme, type ColorScheme } from './lib/color-scheme';
export {
  InspectorPanel,
  InspectorSection,
  type InspectorPanelProps,
  type InspectorSectionProps,
} from './components/inspector-panel';
export {
  RowMenu,
  RowMenuItem,
  type RowMenuItemProps,
  type RowMenuProps,
} from './components/row-menu';
export {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  type ItemProps,
  type ItemMediaProps,
} from './components/item';
export { stretchedLinkClassName } from './lib/stretched-link';
export {
  captionClassName,
  focusRingClassName,
  focusRingInsetClassName,
  overlayTitleClassName,
  rowHoverClassName,
  sectionTitleClassName,
  textLinkClassName,
} from './lib/recipes';
export { PageHeader, type PageHeaderProps } from './components/page-header';
export { MetaList, type MetaListProps } from './components/meta-list';
export {
  Page,
  PageSection,
  Subsection,
  type PageProps,
  type PageSectionProps,
  type PageWidth,
  type SubsectionProps,
} from './components/page';
export {
  CardGrid,
  Inline,
  Stack,
  type CardGridProps,
  type InlineProps,
  type LayoutGap,
  type StackProps,
} from './components/layout';
export {
  PageLink,
  UnsavedChangesGuard,
  useDocumentTitle,
  type PageLinkProps,
} from './components/page-chrome';
export {
  CrashState,
  ForbiddenState,
  NotFoundState,
  PageMessage,
  type BackLink,
  type CrashStateProps,
  type ForbiddenStateProps,
  type NotFoundStateProps,
  type PageMessageProps,
} from './components/page-message';
export {
  QueryState,
  type FoundQueryStateProps,
  type MultiQueryStateProps,
  type NotFoundOption,
  type QueryLike,
  type QueryStateOptions,
  type SingleQueryStateProps,
} from './components/query-state';
export {
  BodySkeleton,
  PageSkeleton,
  SectionSkeleton,
  type BodySkeletonProps,
  type PageSkeletonProps,
  type SectionSkeletonProps,
  type SkeletonPreset,
} from './components/skeletons';
export { FormSection, type FormSectionProps } from './components/form-section';
export {
  SettingRow,
  type SettingControlProps,
  type SettingRowProps,
} from './components/setting-row';
export {
  FormGrid,
  FormGridItem,
  FormLayout,
  SectionOutline,
  type FormGridItemProps,
  type FormGridProps,
  type FormLayoutProps,
  type SectionOutlineProps,
} from './components/form-layout';
export { useFieldStatus } from './components/form-registry';
export {
  FormAlert,
  SaveBar,
  SubmitButton,
  type FormAlertProps,
  type SaveBarProps,
  type SubmitButtonProps,
} from './components/save-bar';
export {
  OneTimeSecret,
  PasswordInput,
  SecretInput,
  StoredSecretInput,
  type OneTimeSecretProps,
  type PasswordInputProps,
  type SecretChange,
  type SecretInputProps,
  type StoredSecretInputProps,
} from './components/secret-input';
export {
  OneTimeSecretDialog,
  type OneTimeSecretDialogProps,
} from './components/one-time-secret-dialog';
export { TabNav, TabNavLink, type TabNavLinkProps, type TabNavProps } from './components/tab-nav';
export { TabCount, type TabCountProps } from './components/tab-count';
export { SectionCard, type SectionCardProps } from './components/section-card';
export { StatCard, StatGroup, type StatCardProps } from './components/stat-card';
export {
  StatusBadge,
  StatusDot,
  staleSurfaceClassName,
  type StatusBadgeProps,
  type StatusDotProps,
  type StatusTone,
} from './components/status-badge';
export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './components/popover';
export { Meter, type MeterProps } from './components/meter';
export { Progress, type ProgressProps } from './components/progress';
export {
  Step,
  StepList,
  type StepListProps,
  type StepProps,
  type StepStatus,
} from './components/step-list';
export { Kbd } from './components/kbd';
export { Slider, StepSlider, type SliderProps, type StepSliderProps } from './components/slider';
export { PointerGauge, type PointerGaugeProps } from './components/pointer-gauge';
export { SourceTag, type SourceTagProps } from './components/source-tag';
export { ScrollArea, ScrollBar } from './components/scroll-area';
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  type SelectItemProps,
  type SelectTriggerProps,
} from './components/select';
export { Switch } from './components/switch';
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type TabsListProps,
  type TabsVariant,
} from './components/tabs';
export { Textarea } from './components/textarea';
export { Toggle, toggleVariants, type ToggleProps } from './components/toggle';
export {
  ToggleGroup,
  ToggleGroupItem,
  type ToggleGroupProps,
  type ToggleGroupItemProps,
} from './components/toggle-group';
export { useDebouncedValue } from './hooks/use-debounced-value';
export { useIsMobile } from './hooks/use-mobile';
export { useNow } from './hooks/use-now';
export { cn } from './lib/utils';
export { copyText } from './lib/clipboard';
export { CopyButton, type CopyButtonProps } from './components/copy-button';
export { CopyableValue, type CopyableValueProps } from './components/copyable-value';
export { JsonViewer, type JsonViewerProps } from './components/json-viewer';
export { LogViewer, type LogViewerProps } from './components/log-viewer';
export { CodeBlock, InlineCode, type CodeBlockProps } from './components/code-block';
export { RelativeTime, type RelativeTimeProps } from './components/relative-time';
export {
  LinkList,
  LinkListItem,
  type LinkListItemProps,
  type LinkListProps,
} from './components/link-list';
export {
  FilterChips,
  type FilterChipOption,
  type FilterChipsProps,
} from './components/filter-chips';
export { OptionSelect, type OptionSelectProps } from './components/option-select';
export type { Option } from './lib/option';
export { createToneMap, humanizeState } from './lib/tone';
export { QueryErrorAlert, type QueryErrorAlertProps } from './components/query-error-alert';
export { downloadJson, downloadText } from './lib/download';
export {
  BYTES_PER_MB,
  formatAge,
  formatBytes,
  formatCount,
  formatDate,
  formatDateTime,
  formatDuration,
  formatLegacyDate,
  formatMegabytes,
  formatPercent,
  formatRelativeTime,
  initials,
  parseLegacyDate,
  plural,
} from './lib/format';

// Host only: the dashboard renders or configures these once, so addons do not need them.
export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
  type SidebarMenuSubButtonProps,
  type SidebarTriggerProps,
  type SidebarProviderProps,
  type SidebarProps,
  type SidebarGroupLabelProps,
  type SidebarMenuButtonProps,
  type SidebarMenuActionProps,
  type SidebarMenuSkeletonProps,
} from './components/sidebar';
export { Toaster, type ToasterProps } from './components/sonner';
export {
  PageChromeProvider,
  type PageChrome,
  type PageChromeProviderProps,
} from './components/page-chrome';
// Lives in the root export so the host can configure maps at startup without loading the map
// subpath (and its stylesheet) on every page.
export { setMapWorkerUrl } from './lib/map-worker';
export { DEFAULT_MAP_STYLES, setMapStyles, type MapStyleUrls } from './lib/map-styles';
