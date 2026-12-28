// Subpath entry for charts of your own design, on Recharts. Apart from `./chart` because the host
// fetches a shared module at startup once it imports it anywhere. The shell must therefore not
// import this entry; it is still offered to addons and loads when one of them asks for it.
export {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartStyle,
  ChartTooltip,
  ChartTooltipContent,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
  type ChartConfig,
  type ChartStyleProps,
  type ChartContainerProps,
  type ChartTooltipContentProps,
  type ChartLegendContentProps,
} from './components/chart';
