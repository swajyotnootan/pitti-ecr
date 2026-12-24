import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { Activity, Building2, ShieldCheck, TrendingUp } from 'lucide-react-native';

export interface StageChartItem {
  label: string;
  value: number;
  color: string;
  gradEnd: string;
}

export interface PlantChartItem {
  code: string;
  label: string;
  total: number;
  open: number;
  closed: number;
  costInr: number;
  color: string;
}

export interface MonthlyTrendItem {
  monthKey: string;
  label: string;
  count: number;
  costInr: number;
}

interface DashboardChartsProps {
  trendData: MonthlyTrendItem[];
  statusData: StageChartItem[];
  plantData: PlantChartItem[];
  onTimePercent: number;
  avgCycleDays: number;
  slaTargetDays: number;
  overdueCount: number;
  customerCount: number;
  internalCount: number;
}

function MonthlyVelocityChart({ data }: { data: MonthlyTrendItem[] }) {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, data.length - 1));
  const safeIdx = Math.min(selectedIdx, Math.max(0, data.length - 1));
  const selected = data[safeIdx];

  const maxVal = Math.max(2, ...data.map((d) => d.count));
  const W = 460;
  const H = 185;
  const padL = 32;
  const padR = 18;
  const padT = 22;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pts = data.map((d, i) => {
    const x = data.length <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (data.length - 1);
    const y = padT + plotH - (d.count / maxVal) * plotH;
    return { x, y, ...d, i };
  });

  // Smooth cubic bezier path
  const linePath = pts.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = pts[idx - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`
      : '';

  const ticks = [0, 0.5, 1];

  return (
    <View className="flex-[1.2] min-w-[330px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
      <View className="flex-row flex-wrap items-center justify-between gap-2 mb-3">
        <View className="flex-row items-center gap-2.5">
          <View className="items-center justify-center w-8 h-8 border border-blue-100 rounded-xl bg-blue-50">
            <TrendingUp size={15} color="#2563EB" />
          </View>
          <View>
            <Text className="text-sm font-bold text-slate-900">ECR Intake Trend (6 Months)</Text>
            <Text className="text-[11px] text-slate-500">Click any month pill to inspect volume & cost</Text>
          </View>
        </View>
        {selected && (
          <View className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">
            <Text className="text-[11px] font-bold text-slate-800">
              {selected.label}: {selected.count} ECR{selected.count === 1 ? '' : 's'} • ₹
              {Math.round(selected.costInr).toLocaleString('en-IN')}
            </Text>
          </View>
        )}
      </View>

      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <LinearGradient id="ecrTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
            <Stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
          </LinearGradient>
        </Defs>

        {ticks.map((t, i) => {
          const y = padT + plotH * (1 - t);
          return (
            <React.Fragment key={i}>
              <Line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={t === 0 ? '#CBD5E1' : '#E2E8F0'}
                strokeDasharray={t === 0 ? undefined : '4 4'}
                strokeWidth={1}
              />
              <SvgText x={padL - 8} y={y + 3} fontSize="9.5" fill="#94A3B8" textAnchor="end">
                {String(Math.round(maxVal * t))}
              </SvgText>
            </React.Fragment>
          );
        })}

        {areaPath ? <Path d={areaPath} fill="url(#ecrTrendGrad)" /> : null}
        {linePath ? (
          <Path d={linePath} fill="none" stroke="#2563EB" strokeWidth={2.5} strokeLinecap="round" />
        ) : null}

        {pts.map((pt) => {
          const active = pt.i === safeIdx;
          return (
            <React.Fragment key={pt.monthKey}>
              {active && (
                <Line
                  x1={pt.x}
                  y1={padT}
                  x2={pt.x}
                  y2={padT + plotH}
                  stroke="#93C5FD"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              )}
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 5.5 : 3.8}
                fill={active ? '#1D4ED8' : '#FFFFFF'}
                stroke="#2563EB"
                strokeWidth={2}
              />
              <SvgText
                x={pt.x}
                y={pt.y - 9}
                fontSize="9.5"
                fontWeight="bold"
                fill={active ? '#1D4ED8' : '#475569'}
                textAnchor="middle"
              >
                {String(pt.count)}
              </SvgText>
              <SvgText
                x={pt.x}
                y={H - 8}
                fontSize="9.5"
                fontWeight={active ? 'bold' : 'normal'}
                fill={active ? '#0F172A' : '#64748B'}
                textAnchor="middle"
              >
                {pt.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>

      {/* Interactive Month Selector Strip */}
      <View className="flex-row flex-wrap items-center gap-1.5 pt-2 mt-1 border-t border-slate-100">
        {data.map((m, idx) => (
          <Pressable
            key={m.monthKey}
            onPress={() => setSelectedIdx(idx)}
            className={`px-2.5 py-1 rounded-md border ${
              idx === safeIdx
                ? 'bg-blue-600 border-blue-600'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <Text
              className={`text-[10px] font-bold ${
                idx === safeIdx ? 'text-white' : 'text-slate-600'
              }`}
            >
              {m.label} ({m.count})
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function StagePipelineChart({ data }: { data: StageChartItem[] }) {
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const W = 470;
  const chartH = 140;
  const topPad = 24;
  const bottomPad = 32;
  const leftPad = 28;
  const barW = 34;
  const gap = 25;
  const svgW = Math.max(W, leftPad + data.length * (barW + gap) + 14);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const selected = data.find((d) => d.label === activeStage);

  return (
    <View className="flex-[1.2] min-w-[330px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
      <View className="flex-row flex-wrap items-center justify-between gap-2 mb-3">
        <View className="flex-row items-center gap-2.5">
          <View className="items-center justify-center w-8 h-8 border border-indigo-100 rounded-xl bg-indigo-50">
            <Activity size={15} color="#4F46E5" />
          </View>
          <View>
            <Text className="text-sm font-bold text-slate-900">Workflow Stage Distribution</Text>
            <Text className="text-[11px] text-slate-500">
              Pipeline spread across {total} total ECR{total === 1 ? '' : 's'}
            </Text>
          </View>
        </View>
        {selected ? (
          <View className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200">
            <Text className="text-[11px] font-bold text-indigo-800">
              {selected.label}: {selected.value} (
              {total > 0 ? Math.round((selected.value / total) * 100) : 0}%)
            </Text>
          </View>
        ) : (
          <View className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">
            <Text className="text-[10px] font-semibold text-slate-600">All 7 Stages</Text>
          </View>
        )}
      </View>

      <Svg width="100%" height={topPad + chartH + bottomPad} viewBox={`0 0 ${svgW} ${topPad + chartH + bottomPad}`}>
        <Defs>
          {data.map((d, idx) => (
            <LinearGradient key={d.label} id={`stgGrad-${idx}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={d.color} stopOpacity="1" />
              <Stop offset="100%" stopColor={d.gradEnd} stopOpacity="0.88" />
            </LinearGradient>
          ))}
        </Defs>

        {ticks.map((t, i) => {
          const y = topPad + chartH * (1 - t);
          return (
            <React.Fragment key={i}>
              <Line
                x1={leftPad}
                y1={y}
                x2={svgW - 10}
                y2={y}
                stroke={t === 0 ? '#CBD5E1' : '#F1F5F9'}
                strokeWidth={1}
              />
              <SvgText x={leftPad - 6} y={y + 3} fontSize="9" fill="#94A3B8" textAnchor="end">
                {String(Math.round(maxVal * t))}
              </SvgText>
            </React.Fragment>
          );
        })}

        {data.map((item, idx) => {
          const h = item.value > 0 ? Math.max(10, Math.round((item.value / maxVal) * chartH)) : 0;
          const x = leftPad + 14 + idx * (barW + gap);
          const y = topPad + chartH - h;
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const isDim = activeStage !== null && activeStage !== item.label;

          return (
            <React.Fragment key={item.label}>
              {/* Ghost Background Track */}
              <Rect x={x} y={topPad} width={barW} height={chartH} rx={7} fill="#F8FAFC" />

              {/* Filled Gradient Bar */}
              {h > 0 && (
                <Rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={7}
                  fill={`url(#stgGrad-${idx})`}
                  opacity={isDim ? 0.35 : 1}
                />
              )}

              <SvgText
                x={x + barW / 2}
                y={h > 0 ? y - 6 : topPad + chartH - 6}
                fontSize="9.5"
                fontWeight="bold"
                fill={item.value > 0 ? '#0F172A' : '#94A3B8'}
                textAnchor="middle"
              >
                {item.value > 0 ? `${item.value}` : '0'}
              </SvgText>
              {item.value > 0 && (
                <SvgText
                  x={x + barW / 2}
                  y={topPad + chartH + 26}
                  fontSize="8"
                  fill="#94A3B8"
                  textAnchor="middle"
                >
                  {`${pct}%`}
                </SvgText>
              )}
              <SvgText
                x={x + barW / 2}
                y={topPad + chartH + 14}
                fontSize="9.5"
                fontWeight="600"
                fill="#475569"
                textAnchor="middle"
              >
                {item.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>

      {/* Filter Legend */}
      <View className="flex-row flex-wrap items-center gap-1.5 pt-2 mt-1 border-t border-slate-100">
        {data.map((d) => {
          const isSel = activeStage === d.label;
          return (
            <Pressable
              key={d.label}
              onPress={() => setActiveStage(isSel ? null : d.label)}
              className={`flex-row items-center gap-1 px-2 py-1 rounded-md border ${
                isSel ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'
              }`}
            >
              <View style={{ backgroundColor: d.color }} className="w-2 h-2 rounded-full" />
              <Text
                className={`text-[10px] font-semibold ${
                  isSel ? 'text-white' : 'text-slate-600'
                }`}
              >
                {d.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function PlantAndSlaRow({
  plantData,
  onTimePercent,
  avgCycleDays,
  slaTargetDays,
  overdueCount,
  customerCount,
  internalCount,
}: {
  plantData: PlantChartItem[];
  onTimePercent: number;
  avgCycleDays: number;
  slaTargetDays: number;
  overdueCount: number;
  customerCount: number;
  internalCount: number;
}) {
  const total = plantData.reduce((s, d) => s + d.total, 0);
  const size = 132;
  const strokeWidth = 17;
  const center = size / 2;
  const radius = center - strokeWidth / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const clampedSla = Math.max(0, Math.min(100, onTimePercent));
  const slaR = 42;
  const slaC = 2 * Math.PI * slaR;
  const slaDash = (clampedSla / 100) * slaC;
  const gaugeColor = clampedSla >= 85 ? '#059669' : clampedSla >= 65 ? '#D97706' : '#DC2626';

  const totalSrc = Math.max(1, customerCount + internalCount);
  const custPct = Math.round((customerCount / totalSrc) * 100);
  const intPct = 100 - custPct;

  return (
    <View className="flex-row flex-wrap gap-4">
      {/* Plant Distribution Donut + Table */}
      <View className="flex-[1.3] min-w-[310px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <View className="flex-row items-center justify-between mb-4">
          <View className="flex-row items-center gap-2.5">
            <View className="items-center justify-center w-8 h-8 border rounded-xl bg-sky-50 border-sky-100">
              <Building2 size={15} color="#0284C7" />
            </View>
            <View>
              <Text className="text-sm font-bold text-slate-900">Plant Volume & Financial Share</Text>
              <Text className="text-[11px] text-slate-500">Multi-plant ECR allocation & open backlog</Text>
            </View>
          </View>
        </View>

        <View className="flex-row flex-wrap items-center gap-5">
          <View className="items-center justify-center" style={{ width: size, height: size }}>
            <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              <Circle cx={center} cy={center} r={radius} stroke="#F1F5F9" strokeWidth={strokeWidth} fill="none" />
              <G rotation="-90" origin={`${center}, ${center}`}>
                {total > 0 &&
                  plantData.map((item) => {
                    if (item.total <= 0) return null;
                    const dash = Math.max(0, (item.total / total) * circumference - 2);
                    const offset = cumulativeOffset;
                    cumulativeOffset += (item.total / total) * circumference;
                    return (
                      <Circle
                        key={item.code}
                        cx={center}
                        cy={center}
                        r={radius}
                        stroke={item.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={-offset}
                        fill="none"
                      />
                    );
                  })}
              </G>
              <SvgText x={center} y={center - 2} fontSize="20" fontWeight="bold" fill="#0F172A" textAnchor="middle">
                {String(total)}
              </SvgText>
              <SvgText x={center} y={center + 13} fontSize="8.5" fontWeight="600" fill="#64748B" textAnchor="middle">
                TOTAL ECRs
              </SvgText>
            </Svg>
          </View>

          <View className="flex-1 min-w-[200px] gap-2">
            {plantData.map((p) => {
              const pct = total > 0 ? Math.round((p.total / total) * 100) : 0;
              return (
                <View
                  key={p.code}
                  className="flex-row items-center justify-between px-3 py-2 border rounded-xl bg-slate-50/80 border-slate-100"
                >
                  <View className="flex-row items-center gap-2.5">
                    <View style={{ backgroundColor: p.color }} className="w-2.5 h-2.5 rounded-full" />
                    <View>
                      <Text className="text-xs font-bold text-slate-800">{p.label}</Text>
                      <Text className="text-[10px] text-slate-500">
                        {p.open} open • {p.closed} closed
                      </Text>
                    </View>
                  </View>
                  <View className="items-end">
                    <Text className="text-xs font-bold text-slate-900">
                      {p.total} <Text className="text-[10px] font-semibold text-slate-400">({pct}%)</Text>
                    </Text>
                    <Text className="text-[10px] font-semibold text-slate-500">
                      ₹{Math.round(p.costInr).toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* SLA & Change Origin Card */}
      <View className="flex-1 min-w-[290px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm justify-between">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2.5">
            <View className="items-center justify-center w-8 h-8 border rounded-xl bg-emerald-50 border-emerald-100">
              <ShieldCheck size={15} color="#059669" />
            </View>
            <View>
              <Text className="text-sm font-bold text-slate-900">SLA Health & Origin</Text>
              <Text className="text-[11px] text-slate-500">Target vs cycle performance</Text>
            </View>
          </View>
          <View
            className={`px-2 py-0.5 rounded-full border ${
              overdueCount > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <Text
              className={`text-[10px] font-bold ${
                overdueCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {overdueCount > 0 ? `${overdueCount} Overdue` : 'On Track'}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-4">
          <Svg width={104} height={104} viewBox="0 0 104 104">
            <Circle cx={52} cy={52} r={slaR} stroke="#F1F5F9" strokeWidth={10} fill="none" />
            <G rotation="-90" origin="52, 52">
              <Circle
                cx={52}
                cy={52}
                r={slaR}
                stroke={gaugeColor}
                strokeWidth={10}
                strokeDasharray={`${slaDash} ${slaC}`}
                strokeLinecap="round"
                fill="none"
              />
            </G>
            <SvgText x={52} y={50} fontSize="17" fontWeight="bold" fill="#0F172A" textAnchor="middle">
              {clampedSla}%
            </SvgText>
            <SvgText x={52} y={64} fontSize="8" fontWeight="600" fill="#64748B" textAnchor="middle">
              ON-TIME SLA
            </SvgText>
          </Svg>

          <View className="flex-1 gap-2.5">
            <View className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <Text className="text-[10px] font-semibold text-slate-500 uppercase">
                Average Cycle Time
              </Text>
              <Text className="text-sm font-extrabold text-slate-900 mt-0.5">
                {avgCycleDays}d{' '}
                <Text className="text-xs font-normal text-slate-500">/ {slaTargetDays}d SLA</Text>
              </Text>
            </View>

            <View>
              <View className="flex-row justify-between mb-1">
                <Text className="text-[10px] font-bold text-blue-700">
                  Customer {custPct}% ({customerCount})
                </Text>
                <Text className="text-[10px] font-bold text-amber-700">
                  Internal {intPct}% ({internalCount})
                </Text>
              </View>
              <View className="flex-row h-2.5 w-full rounded-full overflow-hidden bg-slate-100">
                <View style={{ width: `${custPct}%` }} className="h-full bg-blue-600" />
                <View style={{ width: `${intPct}%` }} className="h-full bg-amber-500" />
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export function DashboardCharts({
  trendData,
  statusData,
  plantData,
  onTimePercent,
  avgCycleDays,
  slaTargetDays,
  overdueCount,
  customerCount,
  internalCount,
}: DashboardChartsProps) {
  return (
    <View className="gap-4">
      <View className="flex-row flex-wrap gap-4">
        <MonthlyVelocityChart data={trendData} />
        <StagePipelineChart data={statusData} />
      </View>
      <PlantAndSlaRow
        plantData={plantData}
        onTimePercent={onTimePercent}
        avgCycleDays={avgCycleDays}
        slaTargetDays={slaTargetDays}
        overdueCount={overdueCount}
        customerCount={customerCount}
        internalCount={internalCount}
      />
    </View>
  );
}