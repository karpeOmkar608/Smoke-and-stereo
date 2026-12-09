'use client';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '@/types/commerce';

export type DailyMetric = { date: string; orders: number; paid: number };
export function DailyCharts({ data }: { data: DailyMetric[] }) {
  if (!data.length) return null;
  const charts = [
    { key: 'paid', title: 'Recorded paid revenue', tick: (value: number) => money(value) },
    { key: 'orders', title: 'Orders', tick: (value: number) => String(value) },
  ];
  return (
    <div className="studio-chart-grid">
      {charts.map(({ key, title, tick }) => (
        <section className="studio-panel" key={key}>
          <h2>{title}</h2>
          <ResponsiveContainer width="100%" height={230} minWidth={1}>
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, bottom: 4, left: 8 }}
              accessibilityLayer
            >
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis
                dataKey="date"
                tickFormatter={(date: string) => date.slice(5)}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
              />
              <YAxis
                tickFormatter={tick}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                allowDecimals={false}
                width={85}
              />
              <Tooltip
                formatter={(value) => [tick(Number(value)), title]}
                contentStyle={{
                  background: 'var(--panel)',
                  color: 'var(--ink)',
                  borderColor: 'var(--line)',
                }}
              />
              <Bar dataKey={key} name={title} fill="var(--ink)" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      ))}
    </div>
  );
}
