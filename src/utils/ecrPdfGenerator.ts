import { drawingImage } from '@/utils/drawingImage';
import * as Print from 'expo-print';
import { Platform } from 'react-native';
import { qmsApi } from '@/services/qmsApi';
import { EcrDetailBundle } from '@/types/qms';

function esc(val?: string | number | null): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tick(val?: boolean): string {
  return val ? '☑' : '☐';
}

function figure(src: string, savedUrl?: string): string {
  if (src) return `<img class="drg" src="${esc(src)}" />`;
  return savedUrl ? '<p class="miss">Image could not be loaded.</p>' : '';
}

// expo-print ignores the html on web, so print it from a hidden frame instead.
function printOnWeb(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.onload = () => {
    const win = frame.contentWindow!;
    win.onafterprint = () => frame.remove();
    win.focus();
    win.print();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

export async function generateEcrPdf(bundle: EcrDetailBundle): Promise<void> {
  const r = bundle.record;

  const sectionsOrder = [
    'HSE',
    'ENGINEERING',
    'MACHINE_SETTER',
    'PRODUCTION_MGR',
    'QUALITY',
    'PURCHASE',
  ];

  const checklistRowsHtml = sectionsOrder
    .map((secCode) => {
      const items = bundle.checklist.filter((i) => i.sectionCode === secCode);
      if (items.length === 0) return '';
      const secTitle = items[0].sectionTitle;
      const allNa = items.every((i) => i.applicability === 'NA');
      const headerRow = `<tr class="sec-hdr"><td colspan="6">${esc(secTitle)} ${
        allNa ? '<span class="na-pill">SECTION MARKED N.A.</span>' : ''
      }</td></tr>`;
      const bodyRows = items
        .map(
          (item) => `
          <tr>
            <td>${item.applicability === 'APPLICABLE' ? '☑' : '☐ N.A.'} ${esc(item.itemLabel)}</td>
            <td>${esc(item.championName || (item.applicability === 'NA' ? 'N.A.' : '—'))}</td>
            <td>${esc(item.targetDate || '')}</td>
            <td>${esc(item.initials || '')}</td>
            <td>${esc(item.implementationDate || '')}</td>
            <td>${esc(item.comments || '')}</td>
          </tr>`
        )
        .join('');
      return headerRow + bodyRows;
    })
    .join('');

  const approvalsHtml = bundle.approvals
    .map(
      (a) => `
      <tr>
        <td>${a.status === 'APPROVED' ? '☑' : a.status === 'REJECTED' ? '☒' : '☐'} ${esc(a.departmentTitle)}</td>
        <td>${esc(a.approverName || (a.status === 'NOT_APPLICABLE' ? 'Open / N.A.' : 'Pending'))}</td>
        <td class="mono">${esc(a.signatureHash ? a.signatureHash.slice(0, 26) + '...' : a.status)}</td>
        <td>${esc(a.signedAt ? a.signedAt.slice(0, 10) : '')}</td>
      </tr>`
    )
    .join('');

  const trainingRowsHtml =
    bundle.trainingSignoffs.length > 0
      ? bundle.trainingSignoffs
          .map(
            (t) => `
        <tr>
          <td>${esc(t.employeeCode)}</td>
          <td>${esc(t.employeeName)}</td>
          <td>${esc(t.operationName || 'General')}</td>
          <td>${esc(t.trainingDate)}</td>
          <td>${t.signedFlag ? 'Signed ✓' : 'Pending'}</td>
          <td>${esc(t.remarks || '')}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="6" style="text-align:center;color:#64748b;">No training rows recorded (${r.trainingApplicable ? 'Training Applicable' : 'Training N.A.'})</td></tr>`;

  const images = await Promise.all(
    bundle.comparisons.map((c) =>
      Promise.all([c.oldRevisionImageUrl, c.newRevisionImageUrl, c.combinedComparisonImageUrl].map(drawingImage))
    )
  );

  const comparisonHtml =
    bundle.comparisons.length > 0
      ? bundle.comparisons
          .map(
            (c, i) => `
        <div class="cmp-card">
          <div class="cmp-title">${esc(c.drawingNumber)} — ${esc(c.partName)} <span style="float:right;font-size:10px;color:${
            c.validationStatus === 'ENGINEERING_VALIDATED' ? '#059669' : '#d97706'
          };">${
            c.validationStatus === 'ENGINEERING_VALIDATED'
              ? `Validated & Locked${c.validatedBy ? ` (${esc(c.validatedBy)})` : ''}`
              : 'Pending Engineering Validation'
          }</span></div>
          <div class="cmp-grid">
            <div class="cmp-box">
              <div class="rev-pill">${esc(c.oldRevision)}</div>
              ${figure(images[i][0], c.oldRevisionImageUrl)}
              <p>${esc(c.oldCalloutNotes || 'Baseline drawing')}</p>
            </div>
            <div class="cmp-box cmp-new">
              <div class="rev-pill rev-new">${esc(c.newRevision)} (Highlighted)</div>
              ${figure(images[i][1], c.newRevisionImageUrl)}
              <p>${esc(c.newCalloutNotes || c.highlightSummary)}</p>
            </div>
          </div>
          ${figure(images[i][2], c.combinedComparisonImageUrl)}
          <div class="cmp-summary"><strong>Change Summary:</strong> ${esc(c.highlightSummary)}</div>
        </div>`
          )
          .join('')
      : `<p style="color:#64748b;">No Rev-to-Rev comparison notes recorded for this ECR.</p>`;

  // Drawings attached or generated on this ECR. PDF and DXF files cannot be embedded here.
  const drawingsHtml = (
    await Promise.all(
      (bundle.drawings || []).map(async (d) => {
        const uri = /\.(png|jpe?g|svg|pdf|dxf)$/i.test(d.fileName) ? await drawingImage(qmsApi.drawingFileUrl(d.id)) : '';
        const note = /\.svg$/i.test(d.fileName) ? ' (illustrative, not a manufacturing drawing)' : '';
        return `<div class="cmp-card"><div class="cmp-title">${esc(d.revisionNo)} ${esc(d.status)}: ${esc(d.fileName)}${note}</div>${
          uri ? `<img class="drg" src="${esc(uri)}" />` : '<p class="miss">Not shown here. Open it from the ECR.</p>'
        }</div>`;
      })
    )
  ).join('');

  const auditHtml =
    bundle.auditLogs.length > 0
      ? bundle.auditLogs
          .map(
            (l) => `
        <tr>
          <td>${esc(l.createdAt?.slice(0, 16).replace('T', ' '))}</td>
          <td>${esc(l.actionType)}</td>
          <td>${esc(l.actorName)} (${esc(l.actorRole)})</td>
          <td>${esc(l.notes || '')}</td>
          <td class="mono">${esc(l.signatureHash?.slice(0, 24))}...</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;color:#64748b;">No digital signature audit events recorded yet.</td></tr>`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ECR ${esc(r.ecrNumber)} - Pitti Engineering Limited</title>
  <style>
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; padding: 18px; color: #0f172a; font-size: 10.5px; }
    .page { page-break-after: always; border: 1.5px solid #0f172a; padding: 12px; margin-bottom: 18px; }
    .page:last-child { page-break-after: auto; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px; }
    .brand { font-size: 18px; font-weight: 900; color: #dc2626; letter-spacing: 0.5px; }
    .title { font-size: 15px; font-weight: 800; text-align: center; }
    .meta { font-size: 9.5px; text-align: right; color: #334155; }
    .bar { display: flex; justify-content: space-between; background: #f1f5f9; padding: 5px 8px; border: 1px solid #cbd5e1; font-weight: 700; margin-bottom: 8px; }
    .sec { border: 1px solid #334155; margin-bottom: 7px; }
    .sec-title { background: #e2e8f0; font-weight: 800; padding: 4px 7px; border-bottom: 1px solid #334155; font-size: 10px; }
    .sec-body { padding: 6px 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { border: 1px solid #94a3b8; padding: 4px 5px; text-align: left; vertical-align: top; font-size: 9.5px; }
    th { background: #f8fafc; font-weight: 700; }
    .sec-hdr td { background: #e2e8f0; font-weight: 800; color: #0f172a; }
    .na-pill { background: #fef3c7; color: #92400e; padding: 1px 5px; border-radius: 4px; font-size: 8.5px; margin-left: 6px; }
    .grid-2 { display: flex; gap: 10px; }
    .col { flex: 1; }
    .mono { font-family: monospace; font-size: 8.5px; }
    .cmp-card { border: 1px solid #cbd5e1; padding: 8px; margin-bottom: 8px; }
    .cmp-title { font-weight: 800; margin-bottom: 6px; font-size: 11px; }
    .cmp-grid { display: flex; gap: 10px; }
    .cmp-box { flex: 1; border: 1px solid #94a3b8; padding: 8px; background: #f8fafc; }
    .cmp-new { border-color: #d97706; background: #fffbeb; }
    .rev-pill { display: inline-block; background: #e2e8f0; padding: 2px 8px; border-radius: 99px; font-weight: 800; margin-bottom: 5px; }
    .rev-new { background: #fbbf24; }
    .cmp-summary { margin-top: 6px; background: #0f172a; color: #fff; padding: 6px 8px; }
    .footer { margin-top: 8px; font-size: 8.5px; color: #64748b; display: flex; justify-content: space-between; }
    .drg { display: block; width: 100%; max-height: 260px; object-fit: contain; background: #fff; margin: 6px 0; }
    .cmp-card { page-break-inside: avoid; }
    .miss { color: #92400e; }
  </style>
</head>
<body>
  <!-- PAGE 1: MSMFT:F:1602 MAIN ECR RECORD -->
  <div class="page">
    <div class="hdr">
      <div><div class="brand">PITTI</div><div style="font-size:8.5px;">Pitti Engineering Limited</div></div>
      <div class="title">ENGINEERING CHANGE REQUEST</div>
      <div class="meta">Format No: ${esc(r.formatNo)}<br/>REV: ${esc(r.formatRev)} | Status: ${esc(r.status)}</div>
    </div>
    <div class="bar">
      <span>ECR #: ${esc(r.ecrNumber)}</span>
      <span>ISSUE DATE: ${esc(r.issueDate)}</span>
      <span>PLANT: ${esc(r.plantCode)}</span>
    </div>

    <div class="sec">
      <div class="sec-title">1. ECR DETAILS</div>
      <div class="sec-body">
        <table>
          <tr><td><strong>Originator:</strong> ${esc(r.originatorName)}</td><td><strong>Customer:</strong> ${esc(r.customerName || 'Internal')}</td><td><strong>Route:</strong> ${esc(r.intakeChannel)}</td></tr>
          <tr><td colspan="2"><strong>Part Name:</strong> ${esc(r.partName)}</td><td><strong>Source:</strong> ${esc(r.changeSource)}</td></tr>
          <tr><td><strong>Part Number:</strong> ${esc(r.partNumber || '—')}</td><td colspan="2"><strong>Drawing Number:</strong> ${esc(r.drawingNumber || '—')}</td></tr>
        </table>
      </div>
    </div>

    <div class="sec">
      <div class="sec-title">2. TYPE OF CHANGE</div>
      <div class="sec-body">
        <strong>Selected:</strong> ${esc(bundle.changeTypeNames.join(' | ') || '—')}
        ${r.referenceText ? `<br/><strong>Ref:</strong> ${esc(r.referenceText)}` : ''}
      </div>
    </div>

    <div class="sec">
      <div class="sec-title">3. DESCRIPTION OF CHANGE, EXPLANATION & EFFECTS</div>
      <div class="sec-body">
        ${r.originalDescription ? `<p><strong>Original (${esc(r.originalLanguage)}):</strong> ${esc(r.originalDescription)}</p>` : ''}
        <p><strong>Change:</strong> ${esc(r.changeDescription)}</p>
        ${r.changeReason ? `<p><strong>Reason:</strong> ${esc(r.changeReason)}</p>` : ''}
        <p><strong>Target Implementation Date:</strong> ${esc(r.targetImplementationDate || '—')} &nbsp;|&nbsp; <strong>Actual Date:</strong> ${esc(r.actualImplementationDate || '—')}</p>
        <div class="grid-2">
          <div class="col">
            <strong>Change Effects:</strong><br/>
            ${tick(r.effectProductInField)} Product in field<br/>
            ${tick(r.effectProductInInventory)} Product in inventory<br/>
            ${tick(r.effectFixtureToolsGauges)} Fixture / Tools / Gauges<br/>
            ${tick(r.effectDocumentation)} Documentation<br/>
            Others: ${esc(r.effectOthers || 'NONE')}
          </div>
          <div class="col">
            <strong>Cost Effects (INR):</strong><br/>
            Prod. Rework: ${r.costApplicable ? esc(r.costProdRework) : 'NA'}<br/>
            Prod. Scrap: ${r.costApplicable ? esc(r.costProdScrap) : 'NA'}<br/>
            Raw Matl. Scrap: ${r.costApplicable ? esc(r.costRawMatlScrap) : 'NA'}<br/>
            Revised Tooling: ${r.costApplicable ? esc(r.costRevisedTooling) : 'NA'}<br/>
            <strong>Total Costs - INR: ${r.costApplicable ? '₹' + Number(r.totalCostInr).toLocaleString('en-IN') : 'NA'}</strong>
          </div>
        </div>
      </div>
    </div>

    <div class="sec">
      <div class="sec-title">4. FEASIBILITY REVIEW & PERMISSION TO PROCEED</div>
      <div class="sec-body">
        Engineering Alert Generated: <strong>${r.engineeringAlertGenerated ? 'Yes' : 'No'}</strong> &nbsp;|&nbsp;
        Customer Approval Required: <strong>${r.customerApprovalRequired ? 'Yes' : 'No'}</strong><br/>
        <strong>ECR Leaders:</strong> Eng Mgr: ${esc(r.leaderEngMgrName || '—')} &nbsp;|&nbsp; QA Mgr: ${esc(r.leaderQaMgrName || '—')}<br/>
        <strong>Comments:</strong> ${esc(r.feasibilityComments || '—')}
      </div>
    </div>

    <div class="sec">
      <div class="sec-title">5. ECR APPROVAL TO PROCEED</div>
      <div class="sec-body">
        <table>
          <tr><th>DEPARTMENT / TITLE</th><th>NAME</th><th>DIGITAL SIGNATURE HASH</th><th>DATE</th></tr>
          ${approvalsHtml}
        </table>
      </div>
    </div>

    <div class="sec">
      <div class="sec-title">6. MATERIAL DISPOSITION & 7. CUT-OFF PLAN</div>
      <div class="sec-body">
        <strong>Pre-Change WIP Disposition:</strong> ${esc(r.materialDisposition)} ${r.dispositionOtherText ? '(' + esc(r.dispositionOtherText) + ')' : ''}<br/>
        <strong>Cut-off PEL Part Sr. No.:</strong> ${esc(r.cutoffPelPartSrNo || '—')} &nbsp;|&nbsp;
        <strong>Cut-off Date:</strong> ${esc(r.cutoffDate || '—')} &nbsp;|&nbsp;
        <strong>WIP Qty:</strong> ${esc(r.affectedWipQty ?? '—')} &nbsp;|&nbsp;
        <strong>FG Qty:</strong> ${esc(r.affectedFgQty ?? '—')}
      </div>
    </div>

    <div class="footer"><span>Pitti QMS Controlled Record</span><span>Page 1 of 4</span></div>
  </div>

  <!-- PAGE 2: CHECKLIST -->
  <div class="page">
    <div class="hdr">
      <div class="brand">PITTI</div>
      <div class="title">ECR Review and Implementation Checklist</div>
      <div class="meta">ECR #: ${esc(r.ecrNumber)}<br/>Issue Date: ${esc(r.issueDate)}</div>
    </div>
    <table>
      <tr>
        <th style="width:28%;">Item</th>
        <th style="width:16%;">Champion(s)</th>
        <th style="width:11%;">Target Date</th>
        <th style="width:11%;">Initials</th>
        <th style="width:11%;">Impl. Date</th>
        <th style="width:23%;">Comments</th>
      </tr>
      ${checklistRowsHtml}
    </table>
    <div class="footer"><span>All captured elements shown per Rule C2 & I3</span><span>Page 2 of 4</span></div>
  </div>

  <!-- PAGE 3: TRAINING SIGNOFF -->
  <div class="page">
    <div class="hdr">
      <div class="brand">PITTI</div>
      <div class="title">ECR Training Signoff</div>
      <div class="meta">ECR #: ${esc(r.ecrNumber)}<br/>Close Date: ${esc(r.closeDate || 'Open')}</div>
    </div>
    <div class="bar">
      <span>Originator: ${esc(r.originatorName)}</span>
      <span>Customer: ${esc(r.customerName || 'Internal')}</span>
      <span>Trainer: ${esc(r.trainerName || '—')}</span>
    </div>
    <div style="margin-bottom:8px;">
      <strong>Part Name:</strong> ${esc(r.partName)} &nbsp;|&nbsp;
      <strong>Part #:</strong> ${esc(r.partNumber || '—')} &nbsp;|&nbsp;
      <strong>Drawing #:</strong> ${esc(r.drawingNumber || '—')}
    </div>
    <table>
      <tr><th>Employ Code</th><th>Employ Name</th><th>Operation</th><th>Training Date</th><th>Signoff</th><th>Remarks</th></tr>
      ${trainingRowsHtml}
    </table>
    <div style="margin-top:12px;border:1px solid #cbd5e1;padding:8px;background:#f8fafc;">
      <strong>Formal Closure Authority:</strong> ${esc(r.closedByName || 'Pending')} (${esc(r.closedByRole || 'Plant Head / HOD QA')})
      ${r.recordIntegrityHash ? `<br/><span class="mono">Integrity Hash: ${esc(r.recordIntegrityHash)}</span>` : ''}
    </div>
    <div class="footer"><span>Skill Matrix Auto-Synced (Rule F4)</span><span>Page 3 of 4</span></div>
  </div>

  <!-- PAGE 4: REV COMPARISON & WHO DID WHAT AUDIT TRAIL -->
  <div class="page">
    <div class="hdr">
      <div class="brand">PITTI</div>
      <div class="title">Rev-to-Rev Comparison & Who-Did-What Audit Trail</div>
      <div class="meta">Pitti Engineering Limited<br/>ECR ${esc(r.ecrNumber)}</div>
    </div>
    ${comparisonHtml}
    ${drawingsHtml}
    <h4 style="margin:12px 0 4px;">Who Did What — Digital Signature & Workflow Log</h4>
    <table>
      <tr><th>Timestamp</th><th>Action</th><th>Actor & Role</th><th>Notes</th><th>Signature Hash</th></tr>
      ${auditHtml}
    </table>
    <div class="footer"><span>Tamper-Evident QMS Evidence</span><span>Page 4 of 4</span></div>
  </div>
</body>
</html>
  `;

  if (Platform.OS === 'web') printOnWeb(html);
  else await Print.printAsync({ html });
}
