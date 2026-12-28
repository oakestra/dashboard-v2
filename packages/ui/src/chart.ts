// Subpath entry for ready-made charts. The shell loads it with the first page (see
// time-series-chart.tsx), so nothing here may import Recharts statically: the drawing is a lazy
// chunk, and the Recharts parts are in `./chart-primitives`.
export {
  TimeSeriesChart,
  type TimeSeries,
  type TimeSeriesPoint,
  type TimeSeriesUnit,
  type TimeSeriesChartProps,
} from './components/time-series-chart';
export { ChartCard, type ChartCardProps } from './components/chart-card';
export {
  assignSeriesColors,
  CHART_COLOR_COUNT,
  seriesColor,
  useChartColors,
  useSeriesColors,
} from './lib/series-colors';
