"use client";

import { useState } from "react";
import type { ComplaintTrendPoint } from "@/types/dashboard";

interface ComplaintTrendsChartProps {
  data: ComplaintTrendPoint[];
}

export function ComplaintTrendsChart({ data }: ComplaintTrendsChartProps) {
  const [hoveredDay, setHoveredDay] = useState<ComplaintTrendPoint | null>(null);

  return (
    <article className="lg:col-span-8 bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-title text-title-md text-dark-text">
            Complaint Trends
          </h2>
          <p className="font-body text-body-sm text-secondary-text">
            {hoveredDay
              ? `${hoveredDay.day}: ${hoveredDay.totalCount} total • ${hoveredDay.aiResolvedCount} AI resolved`
              : "Daily incoming complaints vs. AI-resolved volume (7-day sample)"}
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

      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 640 210"
          className="w-full h-52 min-w-[460px]"
          role="img"
          aria-label="7-day complaint trends bar chart"
        >
          {/* Horizontal Grid Lines */}
          <line x1="40" y1="20" x2="620" y2="20" stroke="#E5EAF1" strokeWidth="1" />
          <line x1="40" y1="65" x2="620" y2="65" stroke="#E5EAF1" strokeWidth="1" />
          <line x1="40" y1="110" x2="620" y2="110" stroke="#E5EAF1" strokeWidth="1" />
          <line x1="40" y1="155" x2="620" y2="155" stroke="#E5EAF1" strokeWidth="1" />
          <line x1="40" y1="180" x2="620" y2="180" stroke="#CBD5E1" strokeWidth="1" />

          {/* Y Axis Labels */}
          <text
            x="8"
            y="24"
            fill="#64748B"
            fontSize="11"
            className="font-mono"
          >
            600
          </text>
          <text
            x="8"
            y="69"
            fill="#64748B"
            fontSize="11"
            className="font-mono"
          >
            450
          </text>
          <text
            x="8"
            y="114"
            fill="#64748B"
            fontSize="11"
            className="font-mono"
          >
            300
          </text>
          <text
            x="8"
            y="159"
            fill="#64748B"
            fontSize="11"
            className="font-mono"
          >
            150
          </text>

          {/* Bars (Mon - Sun) */}
          {data.map((point) => {
            const isHovered = hoveredDay?.day === point.day;
            return (
              <g
                key={point.day}
                onMouseEnter={() => setHoveredDay(point)}
                onMouseLeave={() => setHoveredDay(null)}
                className="cursor-pointer"
              >
                <rect
                  x={point.xTotal}
                  y={180 - point.totalHeight}
                  width="22"
                  height={point.totalHeight}
                  rx="3"
                  fill={isHovered ? "#2646B3" : "#3157D5"}
                />
                <rect
                  x={point.xAi}
                  y={180 - point.aiHeight}
                  width="22"
                  height={point.aiHeight}
                  rx="3"
                  fill={isHovered ? "#006B5A" : "#0F9D85"}
                />
                <text
                  x={point.xLabel}
                  y="198"
                  textAnchor="middle"
                  fill={isHovered ? "#172033" : "#64748B"}
                  fontSize="11"
                  fontWeight={isHovered ? "700" : "400"}
                  className="font-body"
                >
                  {point.day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </article>
  );
}
