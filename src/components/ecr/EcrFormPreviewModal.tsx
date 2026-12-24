import React, { useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, FileDown, FileText, Lock, ShieldCheck, X } from 'lucide-react-native';
import { EcrDetailBundle, UserSummary } from '@/types/qms';
import { DrawingImage } from '@/components/ecr/DrawingImage';

const QMS_LOGO = require('../../../assets/QsutraQMSAppLogo.png');

interface EcrFormPreviewModalProps {
  visible: boolean;
  bundle: EcrDetailBundle;
  users: UserSummary[];
  onClose: () => void;
  onDownloadPdf: () => void;
}

type PageFilter = 'ALL' | 1 | 2 | 3 | 4;

const SECTION_ORDER: Array<{ code: string; title: string }> = [
  { code: 'HSE', title: 'Health, Safety, and Environment' },
  { code: 'ENGINEERING', title: 'Engineering' },
  { code: 'MACHINE_SETTER', title: 'Machine Setter / Prod. Supervisor' },
  { code: 'PRODUCTION_MGR', title: 'Production Manager' },
  { code: 'QUALITY', title: 'Quality' },
  { code: 'PURCHASE', title: 'Purchase' },
];

function fmtDate(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val.length === 10 ? `${val}T00:00:00` : val);
  if (Number.isNaN(d.getTime())) return val;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = months[d.getMonth()];
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

function MncCheckbox({ checked, label }: { checked: boolean; label?: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <View
        style={{
          backgroundColor: checked ? '#2563EB' : '#FFFFFF',
          borderColor: checked ? '#2563EB' : '#CBD5E1',
          borderWidth: 1,
        }}
        className="w-4 h-4 rounded items-center justify-center"
      >
        {checked && <Check size={10} color="#FFFFFF" strokeWidth={3} />}
      </View>
      {label ? (
        <Text
          className={`text-[11px] flex-shrink ${
            checked ? 'text-slate-900 font-semibold' : 'text-slate-600'
          }`}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
}

function SectionHeading({ num, title }: { num: string; title: string }) {
  return (
    <View className="flex-row items-center gap-2 mb-2 mt-4">
      <View style={{ backgroundColor: '#27272A' }} className="px-2 py-0.5 rounded">
        <Text className="text-[9.5px] font-extrabold text-white tracking-wider">{num}</Text>
      </View>
      <Text className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
        {title}
      </Text>
      <View style={{ backgroundColor: '#E2E8F0', height: 1, flex: 1, marginLeft: 4 }} />
    </View>
  );
}

function A4SheetHeader({
  title,
  formatNo,
  formatRev,
  extraMeta,
  isClosed,
}: {
  title: string;
  formatNo: string;
  formatRev: string;
  extraMeta?: string;
  isClosed: boolean;
}) {
  return (
    <View className="border border-slate-300 rounded-xl overflow-hidden mb-3">
      <View style={{ backgroundColor: '#27272A', height: 4 }} />
      <View className="flex-row items-stretch bg-white">
        <View
          style={{ width: 164, backgroundColor: '#27272A' }}
          className="px-3 py-2.5 items-center justify-center"
        >
          <Image source={QMS_LOGO} style={{ width: 118, height: 28 }} resizeMode="contain" />
          <Text className="text-[9px] font-semibold text-slate-300 mt-1">
            Pitti Engineering Ltd.
          </Text>
        </View>

        <View
          style={{ flex: 1, backgroundColor: '#FFFFFF' }}
          className="px-4 py-2.5 items-center justify-center border-r border-slate-200"
        >
          <Text className="text-[9px] font-bold uppercase tracking-widest text-blue-600">
            Quality Management System • Controlled Document
          </Text>
          <Text className="text-sm font-extrabold text-slate-800 text-center mt-0.5">
            {title}
          </Text>
        </View>

        <View
          style={{ width: 190, backgroundColor: '#F8FAFC' }}
          className="px-3 py-2.5 justify-center gap-1"
        >
          <View className="flex-row justify-between">
            <Text className="text-[10px] text-slate-500">Format No:</Text>
            <Text className="text-[10px] font-bold text-slate-800">{formatNo}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text className="text-[10px] text-slate-500">Revision:</Text>
            <Text className="text-[10px] font-bold text-slate-800">
              {formatRev} (11-04-2022)
            </Text>
          </View>
          {extraMeta ? (
            <Text className="text-[10px] font-semibold text-slate-700 text-right">{extraMeta}</Text>
          ) : null}
          {isClosed && (
            <View
              style={{
                backgroundColor: '#ECFDF5',
                borderColor: '#A7F3D0',
                borderWidth: 1,
              }}
              className="self-end mt-0.5 px-2 py-0.5 rounded flex-row items-center gap-1"
            >
              <ShieldCheck size={10} color="#059669" />
              <Text className="text-[9px] font-extrabold text-emerald-700">VERIFIED CLOSED</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function A4SheetFooter({
  pageNo,
  ecrNumber,
  drawingNumber,
  integrityHash,
}: {
  pageNo: number;
  ecrNumber: string;
  drawingNumber?: string;
  integrityHash?: string;
}) {
  return (
    <View className="flex-row items-center justify-between pt-3 mt-4 border-t border-slate-200">
      <Text className="text-[10px] text-slate-400">
        Pitti Engineering Limited • Controlled QMS Record • ECR {ecrNumber}
        {drawingNumber ? ` • Drg ${drawingNumber}` : ''}
        {integrityHash ? ` • SHA-256 ${integrityHash.slice(0, 14)}…` : ''}
      </Text>
      <View
        style={{ backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', borderWidth: 1 }}
        className="px-2.5 py-0.5 rounded"
      >
        <Text className="text-[10px] font-bold text-slate-600">Page {pageNo} of 4</Text>
      </View>
    </View>
  );
}

export function EcrFormPreviewModal({
  visible,
  bundle,
  users,
  onClose,
  onDownloadPdf,
}: EcrFormPreviewModalProps) {
  const [pageFilter, setPageFilter] = useState<PageFilter>('ALL');
  const r = bundle.record;
  const isClosed = r.status === 'CLOSED';

  const findUserByName = (name?: string | null) => {
    if (!name?.trim()) return undefined;
    const t = name.trim().toLowerCase();
    return users.find((u) => u.fullName?.trim().toLowerCase() === t);
  };

  const findUserByCodeOrName = (code?: string | null, name?: string | null) => {
    if (code?.trim()) {
      const c = code.trim().toLowerCase();
      const byCode = users.find((u) => u.employeeCode?.trim().toLowerCase() === c);
      if (byCode) return byCode;
    }
    return findUserByName(name);
  };

  const costLineText = (amount: number | undefined, label: string) => {
    const hasCost = r.costApplicable && amount != null && Number(amount) > 0;
    return {
      checked: hasCost,
      label,
      value: hasCost ? `₹${Number(amount).toLocaleString('en-IN')}` : 'N/A',
    };
  };

  const totalCostDisplay =
    r.costApplicable && r.totalCostInr != null && Number(r.totalCostInr) > 0
      ? `₹${Number(r.totalCostInr).toLocaleString('en-IN')}`
      : 'N/A';

  const changeTypeLabel =
    bundle.changeTypeNames.length > 0 ? bundle.changeTypeNames.join(', ') : r.changeSource;
  const refInfo = r.referenceText?.trim() ? r.referenceText : r.intakeChannel;

  const engLeaderSig = r.leaderEngMgrSignedAt
    ? r.leaderEngSignatureImage || findUserByName(r.leaderEngMgrName)?.signatureImage
    : undefined;
  const qaLeaderSig = r.leaderQaMgrSignedAt
    ? r.leaderQaSignatureImage || findUserByName(r.leaderQaMgrName)?.signatureImage
    : undefined;
  const closureSig = r.closureSignatureImage || findUserByName(r.closedByName)?.signatureImage;

  const trainingRows = Math.max(8, bundle.trainingSignoffs.length);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
        className="flex-1 p-3 items-center justify-center"
      >
        <View
          className="w-full rounded-2xl overflow-hidden border border-slate-300 shadow-2xl"
          style={{
            width: '96%',
            maxWidth: 1180,
            height: Platform.OS === 'web' ? ('93vh' as any) : '94%',
            backgroundColor: '#F1F5F9',
          }}
        >
          {/* Warm Charcoal Enterprise Viewer Toolbar */}
          <View
            style={{ backgroundColor: '#27272A', borderBottomColor: '#3F3F46', borderBottomWidth: 1 }}
            className="px-5 py-3 flex-row items-center justify-between gap-3"
          >
            <View className="flex-row items-center gap-3 flex-1">
              <View
                style={{ backgroundColor: '#3F3F46', borderColor: '#52525B', borderWidth: 1 }}
                className="w-9 h-9 rounded-xl items-center justify-center"
              >
                <FileText size={17} color="#F4F4F5" />
              </View>
              <View className="flex-1">
                <View className="flex-row items-center gap-2 flex-wrap">
                  <Text className="text-sm font-extrabold text-white">
                    Official ECR Preview — {r.ecrNumber}
                  </Text>
                  <View
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.18)',
                      borderColor: 'rgba(52, 211, 153, 0.45)',
                      borderWidth: 1,
                    }}
                    className="px-2.5 py-0.5 rounded-full flex-row items-center gap-1"
                  >
                    <Lock size={9} color="#6EE7B7" />
                    <Text style={{ color: '#A7F3D0' }} className="text-[9.5px] font-bold">
                      {r.status}
                    </Text>
                  </View>
                </View>
                <Text className="text-[11px] text-slate-300 mt-0.5" numberOfLines={1}>
                  {r.formatNo} • REV {r.formatRev} • {r.partName} • Plant {r.plantCode}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={onDownloadPdf}
                style={{ backgroundColor: '#059669' }}
                className="flex-row items-center gap-1.5 px-4 py-2 rounded-xl shadow-sm"
              >
                <FileDown size={14} color="#FFFFFF" />
                <Text className="text-xs font-bold text-white">Download 4-Page PDF</Text>
              </Pressable>
              <Pressable
                onPress={onClose}
                style={{ backgroundColor: '#3F3F46', borderColor: '#52525B', borderWidth: 1 }}
                className="w-9 h-9 rounded-xl items-center justify-center"
              >
                <X size={16} color="#F4F4F5" />
              </Pressable>
            </View>
          </View>

          {/* Clean Page Filter Bar */}
          <View className="bg-white border-b border-slate-200 px-5 py-2 flex-row flex-wrap items-center justify-between gap-2">
            <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Document Sheets
            </Text>
            <View
              style={{ backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', borderWidth: 1 }}
              className="flex-row flex-wrap items-center gap-1 p-1 rounded-xl"
            >
              {[
                { key: 'ALL' as PageFilter, label: 'All 4 Pages' },
                { key: 1 as PageFilter, label: 'Page 1 • ECR (1–7)' },
                { key: 2 as PageFilter, label: 'Page 2 • Checklist' },
                { key: 3 as PageFilter, label: 'Page 3 • Training' },
                { key: 4 as PageFilter, label: 'Page 4 • Rev Compare' },
              ].map((p) => {
                const active = pageFilter === p.key;
                return (
                  <Pressable
                    key={String(p.key)}
                    onPress={() => setPageFilter(p.key)}
                    style={active ? { backgroundColor: '#27272A' } : undefined}
                    className={`px-3 py-1.5 rounded-lg ${active ? 'shadow-sm' : 'hover:bg-white'}`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        active ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Full-Width Scrollable Document Sheets (Minimal Side Margin) */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 12, gap: 16 }}
          >
            {/* ===================== PAGE 1: ENGINEERING CHANGE REQUEST ===================== */}
            {(pageFilter === 'ALL' || pageFilter === 1) && (
              <View
                style={{ width: '100%', backgroundColor: '#FFFFFF' }}
                className="rounded-xl border border-slate-300 p-5 shadow-sm"
              >
                <A4SheetHeader
                  title="ENGINEERING CHANGE REQUEST"
                  formatNo={r.formatNo}
                  formatRev={r.formatRev}
                  isClosed={isClosed}
                />

                {/* Top Meta Strip (4 Equal Columns) */}
                <View
                  style={{ backgroundColor: '#F8FAFC' }}
                  className="flex-row items-stretch border border-slate-200 rounded-xl overflow-hidden mb-2"
                >
                  {[
                    { k: 'ECR Number', v: r.ecrNumber, highlight: false },
                    { k: 'Issue Date', v: fmtDate(r.issueDate), highlight: false },
                    { k: 'Target Date', v: fmtDate(r.targetImplementationDate), highlight: false },
                    { k: 'Record Status', v: r.status, highlight: true },
                  ].map((m, idx) => (
                    <View
                      key={m.k}
                      style={{ width: '25%' }}
                      className={`px-3 py-2 ${idx < 3 ? 'border-r border-slate-200' : ''}`}
                    >
                      <Text className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                        {m.k}
                      </Text>
                      <Text
                        className={`text-xs font-extrabold mt-0.5 ${
                          m.highlight ? 'text-emerald-700' : 'text-slate-800'
                        }`}
                      >
                        {m.v}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* 01. ECR DETAILS */}
                <SectionHeading num="01" title="ECR Details" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  {[
                    ['Originator', r.originatorName, 'Customer', r.customerName || 'Internal'],
                    ['Plant', r.plantCode, 'Drawing No.', r.drawingNumber || '—'],
                    ['Part Name', r.partName, 'Part No.', r.partNumber || '—'],
                  ].map(([k1, v1, k2, v2], idx) => (
                    <View
                      key={k1}
                      className={`flex-row items-stretch ${
                        idx < 2 ? 'border-b border-slate-200' : ''
                      }`}
                    >
                      <View
                        style={{ width: '17%', backgroundColor: '#EFF6FF' }}
                        className="px-3 py-2 border-r border-slate-200 justify-center"
                      >
                        <Text className="text-[11px] font-bold text-slate-700">{k1}</Text>
                      </View>
                      <View
                        style={{ width: '33%', backgroundColor: '#FFFFFF' }}
                        className="px-3 py-2 border-r border-slate-200 justify-center"
                      >
                        <Text className="text-[11px] font-semibold text-slate-900">{v1}</Text>
                      </View>
                      <View
                        style={{ width: '17%', backgroundColor: '#EFF6FF' }}
                        className="px-3 py-2 border-r border-slate-200 justify-center"
                      >
                        <Text className="text-[11px] font-bold text-slate-700">{k2}</Text>
                      </View>
                      <View
                        style={{ width: '33%', backgroundColor: '#FFFFFF' }}
                        className="px-3 py-2 justify-center"
                      >
                        <Text className="text-[11px] font-semibold text-slate-900">{v2}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                {/* 02. TYPE OF CHANGE */}
                <SectionHeading num="02" title="Type of Change & Reference" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View
                    style={{ backgroundColor: '#DBEAFE' }}
                    className="flex-row items-stretch border-b border-slate-300"
                  >
                    <View style={{ width: '50%' }} className="px-3 py-2 border-r border-slate-300">
                      <Text className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-800">
                        Change Source / Type
                      </Text>
                    </View>
                    <View style={{ width: '50%' }} className="px-3 py-2">
                      <Text className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-800">
                        Reference / Intake Channel
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-stretch">
                    <View style={{ width: '50%' }} className="px-3 py-2.5 border-r border-slate-200">
                      <MncCheckbox checked label={changeTypeLabel} />
                    </View>
                    <View style={{ width: '50%' }} className="px-3 py-2.5 justify-center">
                      <Text className="text-[11px] font-medium text-slate-800">
                        {refInfo || '—'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 03. DESCRIPTION, EFFECTS & COST */}
                <SectionHeading num="03" title="Description of Change, Effects & Cost Impact" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View className="p-3.5 bg-white border-b border-slate-200 gap-1">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Change Description &amp; Reason
                    </Text>
                    <Text className="text-xs text-slate-900 leading-5">{r.changeDescription}</Text>
                    {r.changeReason ? (
                      <Text className="text-[11px] text-slate-600 mt-1">
                        <Text className="font-bold text-slate-800">Reason: </Text>
                        {r.changeReason}
                      </Text>
                    ) : null}
                  </View>

                  <View
                    style={{ backgroundColor: '#DBEAFE' }}
                    className="flex-row items-stretch border-b border-slate-300"
                  >
                    <View style={{ width: '50%' }} className="px-3 py-2 border-r border-slate-300">
                      <Text className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-800">
                        Change Effects
                      </Text>
                    </View>
                    <View style={{ width: '50%' }} className="px-3 py-2">
                      <Text className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-800">
                        Cost Effects (INR)
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-stretch">
                    <View style={{ width: '50%' }} className="p-3 gap-2 border-r border-slate-200">
                      <MncCheckbox checked={r.effectProductInField} label="Product in field" />
                      <MncCheckbox
                        checked={r.effectProductInInventory}
                        label="Product in inventory"
                      />
                      <MncCheckbox
                        checked={r.effectFixtureToolsGauges}
                        label="Fixture / Tools / Gauges"
                      />
                      <MncCheckbox checked={r.effectDocumentation} label="Documentation" />
                      <MncCheckbox
                        checked={!!r.effectOthers?.trim()}
                        label={`Others${r.effectOthers?.trim() ? `: ${r.effectOthers}` : ''}`}
                      />
                    </View>
                    <View style={{ width: '50%' }} className="p-3 gap-1.5">
                      {[
                        costLineText(r.costProdRework, 'Prod. Rework'),
                        costLineText(r.costProdScrap, 'Prod. Scrap'),
                        costLineText(r.costRawMatlScrap, 'Raw Matl. Scrap'),
                        costLineText(r.costRevisedTooling, 'Revised Tooling'),
                        costLineText(r.costRecertification, 'Recertification'),
                        costLineText(r.costOther, 'Other'),
                      ].map((c) => (
                        <View key={c.label} className="flex-row items-center justify-between">
                          <MncCheckbox checked={c.checked} label={c.label} />
                          <Text
                            className={`text-[11px] font-semibold ${
                              c.checked ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {c.value}
                          </Text>
                        </View>
                      ))}
                      <View className="flex-row items-center justify-between pt-2 mt-1 border-t border-slate-200">
                        <Text className="text-[11px] font-extrabold text-slate-900">
                          Total Cost Impact
                        </Text>
                        <Text className="text-xs font-extrabold text-blue-700">
                          {totalCostDisplay}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* 04. FEASIBILITY REVIEW */}
                <SectionHeading num="04" title="Feasibility Review & Permission to Proceed" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View
                    style={{ backgroundColor: '#F8FAFC' }}
                    className="flex-row items-stretch border-b border-slate-200"
                  >
                    <View
                      style={{ width: '50%' }}
                      className="p-2.5 border-r border-slate-200 flex-row items-center justify-between gap-2"
                    >
                      <Text className="text-[11px] font-semibold text-slate-700">
                        Engineering Alert Generated?
                      </Text>
                      <View className="flex-row gap-3">
                        <MncCheckbox checked={r.engineeringAlertGenerated} label="Yes" />
                        <MncCheckbox checked={!r.engineeringAlertGenerated} label="No" />
                      </View>
                    </View>
                    <View
                      style={{ width: '50%' }}
                      className="p-2.5 flex-row items-center justify-between gap-2"
                    >
                      <Text className="text-[11px] font-semibold text-slate-700">
                        Customer Approval Required?
                      </Text>
                      <View className="flex-row gap-3">
                        <MncCheckbox checked={r.customerApprovalRequired} label="Yes" />
                        <MncCheckbox checked={!r.customerApprovalRequired} label="No" />
                      </View>
                    </View>
                  </View>

                  <View className="flex-row items-stretch border-b border-slate-200">
                    <View
                      style={{ width: '50%' }}
                      className="p-2.5 border-r border-slate-200 flex-row items-center justify-between gap-2"
                    >
                      <View className="flex-1">
                        <MncCheckbox
                          checked={!!(r.leaderEngMgrSignedAt || r.leaderEngMgrName)}
                          label={`Eng. Manager: ${r.leaderEngMgrName || '—'}`}
                        />
                        {r.leaderEngMgrSignedAt && (
                          <Text className="text-[9.5px] text-emerald-700 ml-6 mt-0.5">
                            Signed {fmtDate(r.leaderEngMgrSignedAt)}
                          </Text>
                        )}
                      </View>
                      {engLeaderSig ? (
                        <View className="px-2 py-1 bg-white border border-slate-200 rounded-lg">
                          <Image
                            source={{ uri: engLeaderSig }}
                            style={{ width: 136, height: 46 }}
                            resizeMode="contain"
                          />
                        </View>
                      ) : null}
                    </View>

                    <View
                      style={{ width: '50%' }}
                      className="p-2.5 flex-row items-center justify-between gap-2"
                    >
                      <View className="flex-1">
                        <MncCheckbox
                          checked={!!(r.leaderQaMgrSignedAt || r.leaderQaMgrName)}
                          label={`Quality Manager: ${r.leaderQaMgrName || '—'}`}
                        />
                        {r.leaderQaMgrSignedAt && (
                          <Text className="text-[9.5px] text-emerald-700 ml-6 mt-0.5">
                            Signed {fmtDate(r.leaderQaMgrSignedAt)}
                          </Text>
                        )}
                      </View>
                      {qaLeaderSig ? (
                        <View className="px-2 py-1 bg-white border border-slate-200 rounded-lg">
                          <Image
                            source={{ uri: qaLeaderSig }}
                            style={{ width: 136, height: 46 }}
                            resizeMode="contain"
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View className="flex-row items-stretch border-b border-slate-200">
                    <View style={{ width: '50%' }} className="p-2.5 border-r border-slate-200">
                      <MncCheckbox
                        checked={!!r.leaderCustomerName?.trim()}
                        label={`Customer (If applicable): ${r.leaderCustomerName || '—'}`}
                      />
                    </View>
                    <View style={{ width: '50%' }} className="p-2.5">
                      <MncCheckbox
                        checked={!!r.leaderOthersName?.trim()}
                        label={`Others: ${r.leaderOthersName || '—'}`}
                      />
                    </View>
                  </View>

                  <View style={{ backgroundColor: '#F8FAFC' }} className="flex-row items-stretch">
                    <View style={{ width: '30%' }} className="px-3 py-2 border-r border-slate-200">
                      <Text className="text-[10px] font-bold text-slate-500">Feasibility Date</Text>
                      <Text className="text-[11px] font-semibold text-slate-900 mt-0.5">
                        {fmtDate(r.feasibilityDate)}
                      </Text>
                    </View>
                    <View style={{ width: '70%' }} className="px-3 py-2">
                      <Text className="text-[10px] font-bold text-slate-500">Comments</Text>
                      <Text className="text-[11px] text-slate-800 mt-0.5">
                        {r.feasibilityComments || '—'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 05. APPROVALS */}
                <SectionHeading num="05" title="ECR Cross-Functional Approval to Proceed" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View
                    style={{ backgroundColor: '#DBEAFE' }}
                    className="flex-row items-stretch border-b border-slate-300"
                  >
                    <View style={{ width: '7%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">SEL</Text>
                    </View>
                    <View style={{ width: '27%' }} className="px-3 py-2 border-r border-slate-300 justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">DEPARTMENT / TITLE</Text>
                    </View>
                    <View style={{ width: '23%' }} className="px-3 py-2 border-r border-slate-300 justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">APPROVER NAME</Text>
                    </View>
                    <View style={{ width: '27%' }} className="px-3 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">DIGITAL SIGNATURE</Text>
                    </View>
                    <View style={{ width: '16%' }} className="px-2 py-2 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">DATE</Text>
                    </View>
                  </View>

                  {bundle.approvals.map((a, idx) => {
                    const approved = a.status === 'APPROVED';
                    const sigUri = approved
                      ? a.signatureImage || findUserByName(a.approverName)?.signatureImage
                      : undefined;
                    return (
                      <View
                        key={a.id}
                        style={{ backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
                        className={`flex-row items-stretch ${
                          idx < bundle.approvals.length - 1 ? 'border-b border-slate-200' : ''
                        }`}
                      >
                        <View style={{ width: '7%' }} className="py-2.5 items-center justify-center border-r border-slate-200">
                          <MncCheckbox checked={approved} />
                        </View>
                        <View style={{ width: '27%' }} className="px-3 py-2 border-r border-slate-200 justify-center">
                          <Text className="text-[11px] font-semibold text-slate-800">
                            {a.departmentTitle}
                          </Text>
                        </View>
                        <View style={{ width: '23%' }} className="px-3 py-2 border-r border-slate-200 justify-center">
                          <Text className="text-[11px] text-slate-900">
                            {a.approverName || '—'}
                          </Text>
                        </View>
                        <View
                          style={{ width: '27%', minHeight: 56 }}
                          className="py-1.5 px-2 items-center justify-center border-r border-slate-200"
                        >
                          {sigUri ? (
                            <View className="px-2 py-1 bg-white border border-slate-200 rounded-md">
                              <Image
                                source={{ uri: sigUri }}
                                style={{ width: 145, height: 44 }}
                                resizeMode="contain"
                              />
                            </View>
                          ) : (
                            <Text
                              className={`text-[10px] font-bold ${
                                approved ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {approved ? `Signed (${a.approverName})` : a.status}
                            </Text>
                          )}
                        </View>
                        <View style={{ width: '16%' }} className="px-2 py-2 items-center justify-center">
                          <Text className="text-[11px] text-slate-700">
                            {a.signedAt ? fmtDate(a.signedAt) : '—'}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* 06–07. DISPOSITION & CUT-OFF */}
                <SectionHeading num="06–07" title="Material Disposition & Cut-Off Plan" />
                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View className="p-3 border-b border-slate-200 flex-row flex-wrap items-center gap-4">
                    <Text className="text-[11px] font-bold text-slate-700">Pre-Change WIP:</Text>
                    <MncCheckbox checked={r.materialDisposition === 'QUARANTINED'} label="Quarantined" />
                    <MncCheckbox checked={r.materialDisposition === 'USE_AS_IS'} label="Use as Is" />
                    <MncCheckbox checked={r.materialDisposition === 'REWORK'} label="Rework" />
                    <MncCheckbox checked={r.materialDisposition === 'SCRAP'} label="Scrap" />
                    <MncCheckbox
                      checked={r.materialDisposition === 'OTHER'}
                      label={
                        r.materialDisposition === 'OTHER' && r.dispositionOtherText
                          ? `Other: ${r.dispositionOtherText}`
                          : 'Other'
                      }
                    />
                  </View>
                  <View style={{ backgroundColor: '#F8FAFC' }} className="flex-row items-stretch">
                    <View style={{ width: '50%' }} className="px-3 py-2 border-r border-slate-200">
                      <Text className="text-[10px] font-bold text-slate-500">
                        Cut-off PEL Part Sr. No.
                      </Text>
                      <Text className="text-xs font-bold text-slate-900 mt-0.5">
                        {r.cutoffPelPartSrNo || '—'}
                      </Text>
                    </View>
                    <View style={{ width: '50%' }} className="px-3 py-2">
                      <Text className="text-[10px] font-bold text-slate-500">Cut-off Date</Text>
                      <Text className="text-xs font-bold text-slate-900 mt-0.5">
                        {fmtDate(r.cutoffDate)}
                      </Text>
                    </View>
                  </View>
                </View>

                <A4SheetFooter
                  pageNo={1}
                  ecrNumber={r.ecrNumber}
                  drawingNumber={r.drawingNumber}
                  integrityHash={r.recordIntegrityHash}
                />
              </View>
            )}

            {/* ===================== PAGE 2: CHECKLIST ===================== */}
            {(pageFilter === 'ALL' || pageFilter === 2) && (
              <View
                style={{ width: '100%', backgroundColor: '#FFFFFF' }}
                className="rounded-xl border border-slate-300 p-5 shadow-sm"
              >
                <A4SheetHeader
                  title="ECR REVIEW & IMPLEMENTATION CHECKLIST"
                  formatNo={r.formatNo}
                  formatRev={r.formatRev}
                  isClosed={isClosed}
                />

                <View className="flex-row items-stretch border border-slate-300 rounded-xl overflow-hidden mb-3">
                  <View style={{ width: '18%', backgroundColor: '#EFF6FF' }} className="px-3 py-2 border-r border-slate-200">
                    <Text className="text-[11px] font-bold text-slate-700">ECR Number</Text>
                  </View>
                  <View style={{ width: '32%' }} className="px-3 py-2 border-r border-slate-200">
                    <Text className="text-[11px] font-extrabold text-slate-900">{r.ecrNumber}</Text>
                  </View>
                  <View style={{ width: '20%', backgroundColor: '#EFF6FF' }} className="px-3 py-2 border-r border-slate-200">
                    <Text className="text-[11px] font-bold text-slate-700">ECR Issue Date</Text>
                  </View>
                  <View style={{ width: '30%' }} className="px-3 py-2">
                    <Text className="text-[11px] font-bold text-slate-900">
                      {fmtDate(r.issueDate)}
                    </Text>
                  </View>
                </View>

                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View
                    style={{ backgroundColor: '#DBEAFE' }}
                    className="flex-row items-stretch border-b border-slate-300"
                  >
                    <View style={{ width: '6%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">APP</Text>
                    </View>
                    <View style={{ width: '28%' }} className="px-2.5 py-2 border-r border-slate-300 justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">CHECKLIST ITEM</Text>
                    </View>
                    <View style={{ width: '18%' }} className="px-2.5 py-2 border-r border-slate-300 justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">CHAMPION(S)</Text>
                    </View>
                    <View style={{ width: '11%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">TARGET</Text>
                    </View>
                    <View style={{ width: '13%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">INITIALS</Text>
                    </View>
                    <View style={{ width: '11%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">IMPL. DATE</Text>
                    </View>
                    <View style={{ width: '13%' }} className="px-2 py-2 justify-center">
                      <Text className="text-[9.5px] font-extrabold text-slate-800">COMMENTS</Text>
                    </View>
                  </View>

                  {SECTION_ORDER.map((sec) => {
                    const secItems = bundle.checklist.filter((c) => c.sectionCode === sec.code);
                    if (secItems.length === 0) return null;
                    const allNa = secItems.every((i) => i.applicability === 'NA');
                    const appCount = secItems.filter((i) => i.applicability === 'APPLICABLE').length;
                    return (
                      <React.Fragment key={sec.code}>
                        <View
                          style={{ backgroundColor: '#F1F5F9' }}
                          className="flex-row items-center justify-between px-3 py-1.5 border-b border-slate-300"
                        >
                          <Text className="text-[10.5px] font-extrabold uppercase tracking-wide text-slate-800">
                            {sec.title}
                          </Text>
                          <View
                            style={{
                              backgroundColor: allNa ? '#E2E8F0' : '#EFF6FF',
                              borderColor: allNa ? '#CBD5E1' : '#BFDBFE',
                              borderWidth: 1,
                            }}
                            className="px-2 py-0.5 rounded-full"
                          >
                            <Text
                              className={`text-[9px] font-bold ${
                                allNa ? 'text-slate-600' : 'text-blue-700'
                              }`}
                            >
                              {allNa ? 'SECTION N.A.' : `${appCount} Applicable`}
                            </Text>
                          </View>
                        </View>

                        {secItems.map((it, idx) => {
                          const app = it.applicability === 'APPLICABLE';
                          const champUser = findUserByName(it.championName);
                          const initSig =
                            app && it.championName && it.initials && it.implementationDate
                              ? it.signatureImage || champUser?.signatureImage
                              : undefined;
                          return (
                            <View
                              key={it.id}
                              style={{ backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
                              className="flex-row items-stretch border-b border-slate-200"
                            >
                              <View style={{ width: '6%' }} className="py-1.5 items-center justify-center border-r border-slate-200">
                                <MncCheckbox checked={app} />
                              </View>
                              <View style={{ width: '28%' }} className="px-2.5 py-1.5 border-r border-slate-200 justify-center">
                                <Text
                                  className={`text-[10.5px] ${
                                    app ? 'text-slate-900 font-medium' : 'text-slate-400'
                                  }`}
                                >
                                  {it.itemLabel}
                                </Text>
                              </View>
                              <View style={{ width: '18%' }} className="px-2.5 py-1.5 border-r border-slate-200 justify-center">
                                <Text className="text-[10.5px] text-slate-800">
                                  {app && it.championName ? it.championName : '—'}
                                </Text>
                              </View>
                              <View style={{ width: '11%' }} className="px-1 py-1.5 border-r border-slate-200 items-center justify-center">
                                <Text className="text-[10px] text-slate-700">
                                  {app && it.targetDate ? fmtDate(it.targetDate) : '—'}
                                </Text>
                              </View>
                              <View
                                style={{ width: '13%', minHeight: 40 }}
                                className="py-1 px-1 items-center justify-center border-r border-slate-200"
                              >
                                {initSig ? (
                                  <View className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">
                                    <Image
                                      source={{ uri: initSig }}
                                      style={{ width: 92, height: 32 }}
                                      resizeMode="contain"
                                    />
                                  </View>
                                ) : (
                                  <Text className="text-[10px] font-bold text-slate-800">
                                    {app && it.initials ? it.initials : '—'}
                                  </Text>
                                )}
                              </View>
                              <View style={{ width: '11%' }} className="px-1 py-1.5 border-r border-slate-200 items-center justify-center">
                                <Text className="text-[10px] text-slate-700">
                                  {app && it.implementationDate ? fmtDate(it.implementationDate) : '—'}
                                </Text>
                              </View>
                              <View style={{ width: '13%' }} className="px-2 py-1.5 justify-center">
                                <Text className="text-[10px] text-slate-600">
                                  {it.comments || '—'}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </View>

                <A4SheetFooter
                  pageNo={2}
                  ecrNumber={r.ecrNumber}
                  drawingNumber={r.drawingNumber}
                  integrityHash={r.recordIntegrityHash}
                />
              </View>
            )}

            {/* ===================== PAGE 3: TRAINING SIGNOFF & FORMAL CLOSURE ===================== */}
            {(pageFilter === 'ALL' || pageFilter === 3) && (
              <View
                style={{ width: '100%', backgroundColor: '#FFFFFF' }}
                className="rounded-xl border border-slate-300 p-5 shadow-sm"
              >
                <A4SheetHeader
                  title="ECR TRAINING SIGNOFF"
                  formatNo={r.formatNo}
                  formatRev={r.formatRev}
                  isClosed={isClosed}
                />

                <View
                  style={{ backgroundColor: '#F8FAFC' }}
                  className="flex-row items-stretch border border-slate-200 rounded-xl overflow-hidden mb-3"
                >
                  <View style={{ width: '33.33%' }} className="px-3.5 py-2 border-r border-slate-200">
                    <Text className="text-[9px] font-bold uppercase text-slate-400">ECR #</Text>
                    <Text className="text-xs font-extrabold text-slate-800 mt-0.5">{r.ecrNumber}</Text>
                  </View>
                  <View style={{ width: '33.33%' }} className="px-3.5 py-2 border-r border-slate-200">
                    <Text className="text-[9px] font-bold uppercase text-slate-400">Issue Date</Text>
                    <Text className="text-xs font-bold text-slate-800 mt-0.5">
                      {fmtDate(r.issueDate)}
                    </Text>
                  </View>
                  <View style={{ width: '33.34%' }} className="px-3.5 py-2">
                    <Text className="text-[9px] font-bold uppercase text-slate-400">Close Date</Text>
                    <Text className="text-xs font-extrabold text-emerald-700 mt-0.5">
                      {fmtDate(r.closeDate)}
                    </Text>
                  </View>
                </View>

                <View className="border border-slate-300 rounded-xl overflow-hidden mb-3">
                  {[
                    ['Originator', r.originatorName, 'Customer', r.customerName || 'Internal'],
                    ['Plant', r.plantCode, 'Drawing No.', r.drawingNumber || '—'],
                    ['Part Name', r.partName, 'Trainer Name', r.trainerName || '—'],
                  ].map(([k1, v1, k2, v2], idx) => (
                    <View
                      key={k1}
                      className={`flex-row items-stretch ${
                        idx < 2 ? 'border-b border-slate-200' : ''
                      }`}
                    >
                      <View
                        style={{ width: '17%', backgroundColor: '#EFF6FF' }}
                        className="px-3 py-2 border-r border-slate-200"
                      >
                        <Text className="text-[11px] font-bold text-slate-700">{k1}</Text>
                      </View>
                      <View style={{ width: '33%' }} className="px-3 py-2 border-r border-slate-200">
                        <Text className="text-[11px] font-semibold text-slate-900">{v1}</Text>
                      </View>
                      <View
                        style={{ width: '17%', backgroundColor: '#EFF6FF' }}
                        className="px-3 py-2 border-r border-slate-200"
                      >
                        <Text className="text-[11px] font-bold text-slate-700">{k2}</Text>
                      </View>
                      <View style={{ width: '33%' }} className="px-3 py-2">
                        <Text className="text-[11px] font-semibold text-slate-900">{v2}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                <View className="border border-slate-300 rounded-xl overflow-hidden">
                  <View
                    style={{ backgroundColor: '#DBEAFE' }}
                    className="flex-row items-stretch border-b border-slate-300"
                  >
                    <View style={{ width: '6%' }} className="px-1 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">#</Text>
                    </View>
                    <View style={{ width: '14%' }} className="px-2 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">EMP CODE</Text>
                    </View>
                    <View style={{ width: '27%' }} className="px-3 py-2 border-r border-slate-300 justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">EMPLOYEE NAME</Text>
                    </View>
                    <View style={{ width: '13%' }} className="px-2 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">DATE</Text>
                    </View>
                    <View style={{ width: '20%' }} className="px-2 py-2 border-r border-slate-300 items-center justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">SIGNOFF</Text>
                    </View>
                    <View style={{ width: '20%' }} className="px-3 py-2 justify-center">
                      <Text className="text-[10px] font-extrabold text-slate-800">REMARKS</Text>
                    </View>
                  </View>

                  {bundle.trainingSignoffs.length === 0 ? (
                    <Text className="p-5 text-xs text-center text-slate-400">
                      No training sign-off records recorded for this ECR.
                    </Text>
                  ) : (
                    Array.from({ length: trainingRows }).map((_, idx) => {
                      const t = bundle.trainingSignoffs[idx];
                      const matched = t
                        ? findUserByCodeOrName(t.employeeCode, t.employeeName)
                        : undefined;
                      const sigUri = t?.signedFlag
                        ? t.signatureImage || matched?.signatureImage
                        : undefined;
                      return (
                        <View
                          key={t ? t.id : `empty-${idx}`}
                          style={{ backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
                          className={`flex-row items-stretch min-h-[50px] ${
                            idx < trainingRows - 1 ? 'border-b border-slate-200' : ''
                          }`}
                        >
                          <View style={{ width: '6%' }} className="px-1 py-1.5 border-r border-slate-200 items-center justify-center">
                            <Text className="text-[10px] font-semibold text-slate-400">{idx + 1}</Text>
                          </View>
                          <View style={{ width: '14%' }} className="px-2 py-1.5 border-r border-slate-200 items-center justify-center">
                            <Text className="text-[10.5px] font-semibold text-slate-700">
                              {t ? t.employeeCode : ''}
                            </Text>
                          </View>
                          <View style={{ width: '27%' }} className="px-3 py-1.5 border-r border-slate-200 justify-center">
                            <Text className="text-[11px] font-semibold text-slate-900">
                              {t ? t.employeeName : ''}
                            </Text>
                          </View>
                          <View style={{ width: '13%' }} className="px-2 py-1.5 border-r border-slate-200 items-center justify-center">
                            <Text className="text-[10.5px] text-slate-700">
                              {t ? (t.signedFlag ? fmtDate(t.trainingDate) : 'Pending') : ''}
                            </Text>
                          </View>
                          <View style={{ width: '20%' }} className="py-1.5 px-1.5 border-r border-slate-200 items-center justify-center">
                            {t ? (
                              t.signedFlag ? (
                                sigUri ? (
                                  <View className="px-2 py-1 bg-white border border-slate-200 rounded-md">
                                    <Image
                                      source={{ uri: sigUri }}
                                      style={{ width: 135, height: 42 }}
                                      resizeMode="contain"
                                    />
                                  </View>
                                ) : (
                                  <View className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                                    <Text className="text-[9.5px] font-bold text-emerald-700">
                                      SIGNED
                                    </Text>
                                  </View>
                                )
                              ) : (
                                <View className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200">
                                  <Text className="text-[9.5px] font-bold text-amber-700">
                                    PENDING
                                  </Text>
                                </View>
                              )
                            ) : null}
                          </View>
                          <View style={{ width: '20%' }} className="px-3 py-1.5 justify-center">
                            <Text className="text-[10.5px] text-slate-600">
                              {t?.signedFlag ? t.remarks || '—' : ''}
                            </Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>

                {isClosed && (
                  <View
                    style={{ backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1 }}
                    className="mt-4 p-3.5 rounded-xl flex-row items-center justify-between gap-3"
                  >
                    <View className="gap-0.5 flex-1">
                      <View className="flex-row items-center gap-1.5">
                        <ShieldCheck size={14} color="#059669" />
                        <Text className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
                          Formal Plant Head Closure &amp; Record Lock
                        </Text>
                      </View>
                      <Text className="text-[11px] text-emerald-800 mt-0.5">
                        Closed by <Text className="font-bold">{r.closedByName || '—'}</Text> (
                        {r.closedByRole || 'PLANT_HEAD'}) on{' '}
                        <Text className="font-bold">{fmtDate(r.closeDate)}</Text>
                      </Text>
                      {r.recordIntegrityHash ? (
                        <Text className="text-[9.5px] text-emerald-700 mt-0.5">
                          Integrity: {r.recordIntegrityHash}
                        </Text>
                      ) : null}
                    </View>
                    {closureSig ? (
                      <View className="px-3.5 py-2 bg-white border border-emerald-200 rounded-xl items-center">
                        <Image
                          source={{ uri: closureSig }}
                          style={{ width: 150, height: 50 }}
                          resizeMode="contain"
                        />
                        <Text className="text-[9.5px] font-semibold text-slate-500 mt-0.5">
                          Authorised Signatory
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}

                <A4SheetFooter
                  pageNo={3}
                  ecrNumber={r.ecrNumber}
                  drawingNumber={r.drawingNumber}
                  integrityHash={r.recordIntegrityHash}
                />
              </View>
            )}

            {/* ===================== PAGE 4: DRAWING REVISION COMPARISON ===================== */}
            {(pageFilter === 'ALL' || pageFilter === 4) && (
              <View
                style={{ width: '100%', backgroundColor: '#FFFFFF' }}
                className="rounded-xl border border-slate-300 p-5 shadow-sm"
              >
                <A4SheetHeader
                  title="DRAWING REVISION COMPARISON"
                  formatNo={r.formatNo}
                  formatRev={r.formatRev}
                  extraMeta={`ECR #: ${r.ecrNumber}`}
                  isClosed={isClosed}
                />

                {bundle.comparisons.length === 0 ? (
                  <View className="p-8 border border-dashed border-slate-300 rounded-xl items-center bg-slate-50">
                    <Text className="text-xs font-medium text-slate-500">
                      No drawing revision comparison uploaded for this ECR.
                    </Text>
                  </View>
                ) : (
                  <View className="gap-4">
                    {bundle.comparisons.map((c) => (
                      <View key={c.id} className="gap-3">
                        <View className="flex-row items-stretch border border-slate-300 rounded-xl overflow-hidden">
                          <View
                            style={{ width: '14%', backgroundColor: '#EFF6FF' }}
                            className="px-3 py-2 border-r border-slate-200"
                          >
                            <Text className="text-[11px] font-bold text-slate-700">Drawing No.</Text>
                          </View>
                          <View style={{ width: '21%' }} className="px-3 py-2 border-r border-slate-200">
                            <Text className="text-[11px] font-bold text-slate-900">{c.drawingNumber}</Text>
                          </View>
                          <View
                            style={{ width: '14%', backgroundColor: '#EFF6FF' }}
                            className="px-3 py-2 border-r border-slate-200"
                          >
                            <Text className="text-[11px] font-bold text-slate-700">Part Name</Text>
                          </View>
                          <View style={{ width: '26%' }} className="px-3 py-2 border-r border-slate-200">
                            <Text className="text-[11px] font-bold text-slate-900">{c.partName}</Text>
                          </View>
                          <View
                            style={{ width: '25%', backgroundColor: c.validationStatus === 'ENGINEERING_VALIDATED' ? '#ECFDF5' : '#FFFBEB' }}
                            className="px-3 py-2 justify-center"
                          >
                            <Text
                              className={`text-[10px] font-bold ${
                                c.validationStatus === 'ENGINEERING_VALIDATED'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {c.validationStatus === 'ENGINEERING_VALIDATED'
                                ? `Validated${c.validatedBy ? `: ${c.validatedBy}` : ''}`
                                : 'Pending Eng. Validation'}
                            </Text>
                          </View>
                        </View>

                        <View className="border border-slate-300 rounded-xl overflow-hidden">
                          <View
                            style={{ backgroundColor: '#DBEAFE' }}
                            className="flex-row items-stretch border-b border-slate-300"
                          >
                            <View style={{ width: '50%' }} className="px-3 py-2 border-r border-slate-300 items-center">
                              <Text className="text-[11px] font-extrabold text-slate-800">
                                Revision — {c.oldRevision}
                              </Text>
                            </View>
                            <View style={{ width: '50%' }} className="px-3 py-2 items-center">
                              <Text className="text-[11px] font-extrabold text-slate-800">
                                Revision — {c.newRevision} (Current)
                              </Text>
                            </View>
                          </View>
                          <View className="flex-row items-stretch">
                            <View
                              style={{ width: '50%', backgroundColor: '#F8FAFC' }}
                              className="p-3 border-r border-slate-200 min-h-[140px] gap-2"
                            >
                              {c.oldRevisionImageUrl ? (
  <View className="bg-white border border-slate-200 rounded-lg p-1.5">
    <DrawingImage
      url={c.oldRevisionImageUrl}
      style={{ width: '100%', height: 160 }}
    />
  </View>
) : null}
                              <Text className="text-[11px] text-slate-700 leading-4">
                                {c.oldCalloutNotes || 'Baseline drawing state'}
                              </Text>
                            </View>
                            <View
                              style={{ width: '50%', backgroundColor: '#FFFBEB' }}
                              className="p-3 min-h-[140px] gap-2"
                            >
                              {c.newRevisionImageUrl ? (
  <View className="bg-white border border-amber-200 rounded-lg p-1.5">
    <DrawingImage
      url={c.newRevisionImageUrl}
      style={{ width: '100%', height: 160 }}
    />
  </View>
) : null}
                              <Text className="text-[11px] font-medium text-slate-900 leading-4">
                                {c.newCalloutNotes || c.highlightSummary}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {c.combinedComparisonImageUrl ? (
  <View className="border border-slate-300 rounded-xl p-2.5 bg-white">
    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
      Combined Revision Comparison Sheet
    </Text>

    <DrawingImage
      url={c.combinedComparisonImageUrl}
      style={{ width: '100%', height: 200 }}
    />
  </View>
) : null}

                        <View
                          style={{ backgroundColor: '#F8FAFC' }}
                          className="border border-slate-200 rounded-xl px-3.5 py-2.5"
                        >
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Change Summary
                          </Text>
                          <Text className="text-[11.5px] font-semibold text-slate-900 mt-0.5">
                            {c.highlightSummary}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                <A4SheetFooter
                  pageNo={4}
                  ecrNumber={r.ecrNumber}
                  drawingNumber={r.drawingNumber}
                  integrityHash={r.recordIntegrityHash}
                />
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}