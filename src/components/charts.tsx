import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MonthlyFlowPoint } from '../lib/analytics'
import { brl, compactBrl } from '../lib/format'

interface FlowTooltipProps {
  active?: boolean
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>
  label?: string
}

function FlowTooltip({ active, payload, label }: FlowTooltipProps): ReactNode {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <span key={item.dataKey} className="chart-tooltip__row">
          <i style={{ background: item.color }} />
          {item.name}
          <b>{brl(Number(item.value ?? 0))}</b>
        </span>
      ))}
    </div>
  )
}

export function CashflowChart({
  data,
  height = 270,
}: {
  data: MonthlyFlowPoint[]
  height?: number
}): ReactNode {
  return (
    <div className="chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="fill-receitas" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#34d399" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="fill-despesas" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f87171" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#f87171" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 6" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
            dy={8}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={62}
            tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
            tickFormatter={(value: number) => compactBrl(value)}
          />
          <Tooltip content={<FlowTooltip />} cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="receitas"
            name="Receitas"
            stroke="#34d399"
            strokeWidth={2.2}
            fill="url(#fill-receitas)"
            isAnimationActive={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }}
          />
          <Area
            type="monotone"
            dataKey="despesas"
            name="Despesas"
            stroke="#f87171"
            strokeWidth={1.8}
            strokeDasharray="5 4"
            fill="url(#fill-despesas)"
            isAnimationActive={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

const DONUT_COLORS = ['#10b981', '#f5b544', '#f87171']

export function PortfolioDonut({
  paid,
  open,
  overdue,
  total,
  capitalNaRua,
}: {
  paid: number
  open: number
  overdue: number
  total: number
  capitalNaRua: number
}): ReactNode {
  const data = [
    { name: 'Já recebido', value: paid, color: DONUT_COLORS[0] },
    { name: 'A receber', value: open, color: DONUT_COLORS[1] },
    { name: 'Em atraso', value: overdue, color: DONUT_COLORS[2] },
  ]
  return (
    <div className="donut-wrap">
      <div className="donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="94%"
              paddingAngle={3}
              cornerRadius={5}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => brl(Number(value))}
              contentStyle={{
                background: 'var(--surface-3)',
                border: '1px solid var(--border-strong)',
                borderRadius: 10,
                fontSize: 12,
                color: 'var(--text-primary)',
              }}
              itemStyle={{ color: 'var(--text-primary)' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-chart__center">
          <span>Carteira</span>
          <strong>{compactBrl(total)}</strong>
        </div>
      </div>
      <div className="donut-legend">
        {data.map((entry) => (
          <div key={entry.name} className="donut-legend__row">
            <span className="donut-legend__dot" style={{ background: entry.color }} />
            <span className="donut-legend__label">{entry.name}</span>
            <strong>{brl(entry.value)}</strong>
          </div>
        ))}
        <div className="donut-legend__row donut-legend__row--capital">
          <span className="donut-legend__dot" style={{ background: '#60a5fa' }} />
          <span className="donut-legend__label">Capital na rua</span>
          <strong>{brl(capitalNaRua)}</strong>
        </div>
      </div>
    </div>
  )
}
