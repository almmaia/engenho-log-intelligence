import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

type ActivityPoint = { day: string; findings: number; analyzed: number }

export default function ActivityChart({ data }: { data: ActivityPoint[] }) {
  return <ResponsiveContainer width="100%" height="100%">
    <AreaChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: -18 }}>
      <defs>
        <linearGradient id="areaBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#497fbd" stopOpacity={0.16} />
          <stop offset="95%" stopColor="#497fbd" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="areaAmber" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#edaa52" stopOpacity={0.12} />
          <stop offset="100%" stopColor="#edaa52" stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid stroke="#edf1f5" vertical={false} />
      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8995a5', fontSize: 11 }} dy={9} />
      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8995a5', fontSize: 11 }} />
      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e8edf2', fontSize: 12 }} />
      <Area type="monotone" dataKey="analyzed" name="Registros analisados" stroke="#497fbd" strokeWidth={2.4} fill="url(#areaBlue)" />
      <Area type="monotone" dataKey="findings" name="Ocorrências" stroke="#e6a44f" strokeWidth={2} fill="url(#areaAmber)" />
    </AreaChart>
  </ResponsiveContainer>
}
