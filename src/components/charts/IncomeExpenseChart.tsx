import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthPoint } from '@/lib/finance';
import { monthLabel } from '@/utils/date';
import { formatBRLCompact } from '@/utils/format';
import { AXIS_PROPS, CHART } from './chartTheme';
import { ChartTooltip } from './ChartTooltip';
import { ChartLegend } from './Legend';

export function IncomeExpenseChart({ data, height = 260 }: { data: MonthPoint[]; height?: number }) {
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.key, 'short') }));
  return (
    <div>
      <ChartLegend
        items={[
          { label: 'Receitas', color: CHART.income },
          { label: 'Despesas', color: CHART.expense },
        ]}
      />
      <div className="mt-3" style={{ height }} role="img" aria-label="Gráfico de barras de receitas e despesas por mês">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 4" />
            <XAxis dataKey="label" {...AXIS_PROPS} />
            <YAxis {...AXIS_PROPS} width={78} tickFormatter={(v: number) => formatBRLCompact(v)} />
            <Tooltip
              cursor={{ fill: CHART.cursor }}
              content={({ active, payload, label }) => (
                <ChartTooltip active={active} payload={payload} label={label as string | number | undefined} />
              )}
            />
            <Bar dataKey="income" name="Receitas" fill={CHART.income} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expense" name="Despesas" fill={CHART.expense} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
