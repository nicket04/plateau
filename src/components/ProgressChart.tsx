import { useEffect, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import type { ChartMetric } from '../db'
import { formatAxisValue, yAxisTicks, type ChartPoint } from '../chart'
import { cssColor, useScheme, useTheme } from '../theme'

const DAY = 24 * 60 * 60 * 1000

interface Props {
  points: ChartPoint[]
  metric: ChartMetric
  selectedId?: string
  onSelect: (point: ChartPoint) => void
}

/** Liniengraph: X = Datum, ein Punkt pro Training. Punkte antippen wählt sie aus. */
export function ProgressChart({ points, metric, selectedId, onSelect }: Props) {
  // Farben aus den CSS-Variablen des aktuellen Modus (Recharts braucht echte Werte).
  const theme = useTheme()
  // Beim ersten Erscheinen zeichnet sich der Graph von links nach rechts ein (Fortschritt über
  // die Zeit). Danach nicht mehr – auch nicht beim Wechsel von Zeitraum oder Messwert.
  const [reveal, setReveal] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setReveal(false), 1200)
    return () => clearTimeout(t)
  }, [])
  // Auch beim Wechsel des Farbschemas neu zeichnen (die Farben kommen aus dem CSS).
  const scheme = useScheme()
  const ACCENT = cssColor('--c-accent-line')
  const SECONDARY = cssColor('--c-secondary')
  const HAIRLINE = cssColor('--c-hairline')
  const SURFACE = cssColor('--c-surface')
  const xs = points.map((p) => p.x)
  const min = Math.min(...xs)
  const max = Math.max(...xs)
  // Bei nur einem Datum etwas Platz links/rechts lassen.
  const domain: [number, number] = min === max ? [min - 3 * DAY, max + 3 * DAY] : [min, max]

  // Höchstens 4 Beschriftungen an echten Trainingstagen.
  const uniqueXs = [...new Set(xs)]
  const tickCount = Math.min(4, uniqueXs.length)
  const ticks =
    tickCount <= 1
      ? uniqueXs
      : Array.from({ length: tickCount }, (_, i) => uniqueXs[Math.round((i * (uniqueXs.length - 1)) / (tickCount - 1))])

  const yTicks = yAxisTicks(points.map((p) => p.value), metric)

  const formatTick = (x: number) => {
    const d = new Date(x)
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`
  }

  return (
    <div className="chart" data-theme-key={`${scheme}-${theme}`}>
      {reveal && <span className="chart-reveal" aria-hidden />}
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={points} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={HAIRLINE} vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            scale="time"
            domain={domain}
            ticks={ticks}
            tickFormatter={formatTick}
            stroke={HAIRLINE}
            tick={{ fill: SECONDARY, fontSize: 12 }}
            tickLine={false}
            padding={{ left: 12, right: 12 }}
          />
          <YAxis
            dataKey="value"
            width={48}
            domain={[yTicks[0], yTicks[yTicks.length - 1]]}
            ticks={yTicks}
            tickFormatter={(v: number) => formatAxisValue(metric, v)}
            tick={{ fill: SECONDARY, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <Line
            dataKey="value"
            stroke={ACCENT}
            strokeWidth={2.5}
            isAnimationActive={false}
            activeDot={false}
            dot={(props: { cx?: number; cy?: number; index?: number; payload?: ChartPoint }) => {
              const { cx, cy, index, payload } = props
              if (cx == null || cy == null || !payload) return <g key={index} />
              const selected = payload.session.workout.id === selectedId
              const latest = index === points.length - 1
              return (
                <g key={index} onClick={() => onSelect(payload)} style={{ cursor: 'pointer' }}>
                  {/* große, unsichtbare Tap-Fläche */}
                  <circle cx={cx} cy={cy} r={16} fill="transparent" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={selected ? 7 : latest ? 5.5 : 3.5}
                    fill={selected ? SURFACE : ACCENT}
                    stroke={selected ? ACCENT : 'none'}
                    strokeWidth={selected ? 3 : 0}
                  />
                </g>
              )
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
