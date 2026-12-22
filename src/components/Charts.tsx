"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tooltipStyle = {
  background: "#141414",
  border: "1px solid #2c2c2c",
  borderRadius: 8,
  color: "#f3f3f3",
};

export function SpendLeadsChart({
  data,
}: {
  data: { date: string; spend: number; leads: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data}>
        <CartesianGrid stroke="#222" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "#8d8d8d", fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
        <YAxis yAxisId="spend" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <YAxis yAxisId="leads" orientation="right" tick={{ fill: "#8d8d8d", fontSize: 11 }} domain={[0, (max: number) => Math.ceil(max * 1.15)]} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar yAxisId="spend" dataKey="spend" fill="#3ddc84" radius={[3, 3, 0, 0]} />
        <Line yAxisId="leads" type="monotone" dataKey="leads" stroke="#f3f3f3" dot={false} strokeWidth={2} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function CplBars({
  data,
}: {
  data: { name: string; cpl: number; target: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid stroke="#222" vertical={false} />
        <XAxis dataKey="name" hide />
        <YAxis tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="cpl" fill="#e0b04a" radius={[3, 3, 0, 0]} />
        <Bar dataKey="target" fill="#3a3a3a" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({
  data,
  target,
}: {
  data: { label: string; spend: number; cpl: number | null }[];
  target: number;
}) {
  const rows = data.map((row) => ({ ...row, target }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={rows}>
        <CartesianGrid stroke="#222" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <YAxis yAxisId="cpl" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <YAxis yAxisId="spend" orientation="right" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend />
        <Line yAxisId="cpl" type="monotone" dataKey="cpl" stroke="#3ddc84" strokeWidth={2} />
        <Line yAxisId="spend" type="monotone" dataKey="spend" stroke="#8ab4ff" strokeWidth={2} />
        <Line yAxisId="cpl" type="monotone" dataKey="target" stroke="#e0b04a" strokeDasharray="4 4" dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function MonthChart({
  data,
}: {
  data: { month: string; spend: number; leads: number; cpl: number | null }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data}>
        <CartesianGrid stroke="#222" vertical={false} />
        <XAxis dataKey="month" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <YAxis yAxisId="spend" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <YAxis yAxisId="cpl" orientation="right" tick={{ fill: "#8d8d8d", fontSize: 11 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend />
        <Bar yAxisId="spend" dataKey="spend" fill="#3ddc84" radius={[3, 3, 0, 0]} />
        <Line yAxisId="cpl" type="monotone" dataKey="cpl" name="cpl" stroke="#f3f3f3" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
