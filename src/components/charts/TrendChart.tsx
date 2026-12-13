import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { monthLabel } from '@/utils/date';
import { formatBRLCompact, formatPercent } from '@/utils/format';
import { AXIS_PROPS, CHART } from './chartTheme';
import { ChartTooltip } from './ChartTooltip';
import { ChartLegend } from './Legend';

interface Series {
  key: string;
  label: string;
  color: string;
}

interface Props {
  data: Array<{ key: string } & Record<string, number | string | null>>;
  series: Series[];
  format?: 'currency' | 'percent';
  height?: number;
  referenceY?: number;
  ariaLabel: string;
}

/** Linhas de evolução mensal (uma escala só — nunca eixo duplo). */
export function TrendChart({ data, series, format = 'currency', height = 240, referenceY, ariaLabel }: Props) {
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.key, 'short') }));
  return (
    <div>
      {series.length > 1 && <ChartLegend items={series.map((s) => ({ label: s.label, color: s.color }))} />}
      <div className="mt-3" style={{ height }} role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 4" />
            <XAxis dataKey="label" {...AXIS_PROPS} />
            <YAxis
              {...AXIS_PROPS}
              width={78}
              tickFormatter={(v: number) => (format === 'percent' ? formatPercent(v) : formatBRLCompact(v))}
            />
            {referenceY !== undefined && <ReferenceLine y={referenceY} stroke={CHART.axis} strokeDasharray="4 4" />}
            <Tooltip
              cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
              content={({ active, payload, label }) => (
                <ChartTooltip active={active} payload={payload} label={label as string | number | undefined} valueFormat={format} />
              )}
            />
            {series.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 2, fill: '#10162a' }}
                activeDot={{ r: 5, strokeWidth: 2, stroke: '#10162a' }}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
