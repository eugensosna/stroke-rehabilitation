// Спільні налаштування графіків ApexCharts: українська локаль, кольори для світлої й темної теми.
import { computed } from 'vue'
import type { ApexOptions } from 'apexcharts'
import { useTheme } from '@/components/layout/ThemeProvider.vue'

export const CHART_COLORS = {
  brand: '#465fff',
  success: '#12b76a',
  error: '#f04438',
  warning: '#f79009',
  muted: '#98a2b3',
}

const UK_LOCALE = {
  name: 'uk',
  options: {
    months: ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'],
    shortMonths: ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'],
    days: ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', "П'ятниця", 'Субота'],
    shortDays: ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    toolbar: { exportToSVG: 'SVG', exportToPNG: 'PNG', menu: 'Меню', selection: 'Вибір', selectionZoom: 'Масштаб', zoomIn: 'Збільшити', zoomOut: 'Зменшити', pan: 'Зсув', reset: 'Скинути' },
  },
}

/** Базові параметри, однакові для всіх графіків профілю */
export function useChartBase() {
  const { isDarkMode } = useTheme()
  return computed<ApexOptions>(() => {
    const text = isDarkMode.value ? '#98a2b3' : '#667085'
    const grid = isDarkMode.value ? '#1d2939' : '#f2f4f7'
    return {
      chart: {
        fontFamily: 'Outfit, sans-serif',
        toolbar: { show: false },
        zoom: { enabled: false },
        locales: [UK_LOCALE],
        defaultLocale: 'uk',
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
