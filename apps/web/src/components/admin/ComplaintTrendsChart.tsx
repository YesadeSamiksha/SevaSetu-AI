"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ComplaintTrendPoint } from "@/types/dashboard";

interface ComplaintTrendsChartProps {
  data: ComplaintTrendPoint[];
}

export function ComplaintTrendsChart({ data }: ComplaintTrendsChartProps) {
  return (
    <article className="lg:col-span-8 bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-title text-title-md text-dark-text">
            Complaint Trends
          </h2>
          <p className="font-body text-body-sm text-secondary-text">
            Daily incoming complaints vs. AI-resolved volume (interactive 7-day sample)
          </p>
        </div>

        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-secondary-text">
            <span
              className="w-2.5 h-2.5 rounded-sm bg-primary"
              aria-hidden="true"
            />
            Total Complaints
          </span>
          <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-secondary-text">
            <span
              className="w-2.5 h-2.5 rounded-sm bg-accent"
              aria-hidden="true"
            />
            AI Resolved
          </span>
        </div>
      </div>

      <div className="w-full h-56" aria-label="7-day complaint trends bar chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            barGap={4}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
            <XAxis
              dataKey="day"
              tick={{ fill: "#64748B", fontSize: 12 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "#64748B", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#EFEFFF", opacity: 0.45 }}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#E5EAF1",
                borderRadius: "8px",
                fontSize: "12px",
                color: "#172033",
              }}
            />
            <Bar
              dataKey="totalCount"
              name="Total Complaints"
              fill="#3157D5"
              radius={[4, 4, 0, 0]}
              animationDuration={650}
            />
            <Bar
              dataKey="aiResolvedCount"
              name="AI Resolved"
              fill="#0F9D85"
              radius={[4, 4, 0, 0]}
              animationDuration={800}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </article>
  );
}
