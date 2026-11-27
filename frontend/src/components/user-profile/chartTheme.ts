// Спільні налаштування графіків ApexCharts: локаль поточної мови, кольори для світлої й темної теми.
import { computed } from 'vue'
import type { ApexOptions } from 'apexcharts'
import { useTheme } from '@/components/layout/ThemeProvider.vue'
import { currentLocale, localeTag, t } from '@/i18n'

export const CHART_COLORS = {
  brand: '#465fff',
  success: '#12b76a',
  error: '#f04438',
  warning: '#f79009',
  muted: '#98a2b3',
}

/** Локаль ApexCharts для поточної мови інтерфейсу: назви місяців і днів — з Intl */
function chartLocale(locale: string) {
  const tag = localeTag()
  const month = (style: 'long' | 'short') =>
    Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(tag, { month: style, timeZone: 'UTC' }).format(Date.UTC(2024, m, 1)))
  // 2024-01-07 — неділя
  const day = (style: 'long' | 'short') =>
    Array.from({ length: 7 }, (_, d) => new Intl.DateTimeFormat(tag, { weekday: style, timeZone: 'UTC' }).format(Date.UTC(2024, 0, 7 + d)))
  return {
    name: locale,
    options: {
      months: month('long'),
      shortMonths: month('short'),
      days: day('long'),
      shortDays: day('short'),
      toolbar: {
        exportToSVG: 'SVG',
        exportToPNG: 'PNG',
        menu: t('chart.menu'),
        selection: t('chart.selection'),
        selectionZoom: t('chart.selectionZoom'),
        zoomIn: t('chart.zoomIn'),
        zoomOut: t('chart.zoomOut'),
        pan: t('chart.pan'),
        reset: t('chart.reset'),
      },
    },
  }
}

/** Базові параметри, однакові для всіх графіків профілю */
export function useChartBase() {
  const { isDarkMode } = useTheme()
  return computed<ApexOptions>(() => {
    const text = isDarkMode.value ? '#98a2b3' : '#667085'
    const grid = isDarkMode.value ? '#1d2939' : '#f2f4f7'
    const locale = currentLocale()
    return {
      chart: {
        fontFamily: 'Outfit, sans-serif',
        toolbar: { show: false },
        zoom: { enabled: false },
        locales: [chartLocale(locale)],
        defaultLocale: locale,
        background: 'transparent',
        animations: { enabled: true, speed: 300 },
      },
      theme: { mode: isDarkMode.value ? 'dark' : 'light' },
      grid: { borderColor: grid, strokeDashArray: 4, xaxis: { lines: { show: false } } },
      dataLabels: { enabled: false },
      legend: { position: 'top', horizontalAlign: 'left', labels: { colors: text }, markers: { size: 6 } },
      xaxis: { labels: { style: { colors: text } }, axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: { labels: { style: { colors: text } } },
      tooltip: { theme: isDarkMode.value ? 'dark' : 'light' },
    }
  })
}

/** YYYY-MM-DD → мітка часу опівночі UTC (вісь datetime показує дати в UTC, тож день не зсувається) */
export function utcTs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`)
}

/** Вісь дат для щоденних даних */
export function dateAxis(base: ApexOptions): ApexOptions['xaxis'] {
  return {
    ...base.xaxis,
    type: 'datetime',
    labels: { ...base.xaxis?.labels, datetimeUTC: true, format: 'dd MMM' },
  }
}
