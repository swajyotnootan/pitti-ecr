import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

interface ChartItem {
  label: string;
  value: number;
  color?: string;
}

interface DashboardChartsProps {
  statusData: ChartItem[];
  plantData: ChartItem[];
}

function SimpleBarChart({ title, data }: { title: string; data: ChartItem[] }) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const chartHeight = 120;
  const barWidth = 36;
  const gap = 22;
  const width = Math.max(260, data.length * (barWidth + gap) + 20);

  return (
    <View className="flex-1 min-w-[280px] bg-white rounded-2xl border border-slate-200 p-4">
      <Text className="text-slate-900 font-bold text-sm mb-3">{title}</Text>
      <Svg width="100%" height={chartHeight + 36} viewBox={`0 0 ${width} ${chartHeight + 36}`}>
        {data.map((item, idx) => {
          const h = Math.max(6, Math.round((item.value / maxVal) * chartHeight));
          const x = 14 + idx * (barWidth + gap);
          const y = chartHeight - h + 8;
          return (
            <React.Fragment key={item.label}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={h}
                rx={6}
                fill={item.color || '#2563EB'}
              />
              <SvgText
                x={x + barWidth / 2}
                y={y - 4}
                fontSize="10"
                fontWeight="bold"
                fill="#0F172A"
                textAnchor="middle"
              >
                {String(item.value)}
              </SvgText>
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight + 24}
                fontSize="9"
                fill="#64748B"
                textAnchor="middle"
              >
                {item.label.slice(0, 8)}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export function DashboardCharts({ statusData, plantData }: DashboardChartsProps) {
  return (
    <View className="flex-row flex-wrap gap-4">
      <SimpleBarChart title="ECRs by Workflow Stage" data={statusData} />
      <SimpleBarChart title="ECRs by Plant" data={plantData} />
    </View>
  );
}
