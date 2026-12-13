/** Paleta dos gráficos — validada para daltonismo (CVD ΔE ≥ 8) e contraste ≥ 3:1 sobre a superfície escura. */
export const CHART = {
  income: '#0fa58c',
  expense: '#ef6461',
  savings: '#8b7cf6',
  grid: '#1f2742',
  axis: '#646d8a',
  cursor: 'rgba(139, 124, 246, 0.08)',
} as const;

export const AXIS_PROPS = {
  stroke: CHART.axis,
  tick: { fill: CHART.axis, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;
