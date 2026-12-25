import React, { useState, useEffect } from 'react';
import {
  MemberProfile,
  EventItem,
  BookingItem,
  PaymentItem,
  QualificationRecord,
  QualificationRule,
  SupportTicketItem,
  SupportMessageItem,
  SupportStatus,
  SUPPORT_STATUSES,
  AnnouncementItem,
  VerificationStatus,
} from '../../types';
import { useApp } from '../../context/AppContext';
import {
  adminUpsertQualificationRecord,
  adminSaveQualificationRule,
  listSupportMessages,
  replyToSupportTicket,
  adminUpdateSupportTicket,
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  formatFirestoreDate,
} from '../../services/firestoreService';
import {
  apiAdminUpsertQualification,
  apiAdminAddQualificationRule,
  apiListSupportMessages,
  apiReplySupportTicket,
  apiAdminUpdateSupportTicket,
  apiAdminCreateAnnouncement,
  apiAdminDeleteAnnouncement,
} from '../../services/portalApi';
import { exportToCsv, exportReportToPdf } from '../../utils/exportUtils';
import { StatusLabel } from '../CommonUI';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download, FileText, Plus, Send, Trash2 } from 'lucide-react';

interface AdminInsightsViewProps {
  section: 'qualification' | 'helpdesk' | 'announcements' | 'reports';
  members: MemberProfile[];
  events: EventItem[];
  bookings: BookingItem[];
  payments: PaymentItem[];
  qualRecords: QualificationRecord[];
  qualRules: QualificationRule[];
  supportTickets: SupportTicketItem[];
  announcements: AnnouncementItem[];
  onRefresh: () => Promise<void>;
}

export const AdminInsightsView: React.FC<AdminInsightsViewProps> = ({
  section,
  members,
  events,
  bookings,
  payments,
  qualRecords,
  qualRules,
  supportTickets,
  announcements,
  onRefresh,
}) => {
  const { user, profile, authSource, getBearerToken, showToast } = useApp();

  // Qualification Record form
  const [qUserId, setQUserId] = useState(members[0]?.uid || '');
  const [qMonth, setQMonth] = useState('2026-12');
  const [qCurrLevel, setQCurrLevel] = useState('Qualified Producer');
  const [qNextLevel, setQNextLevel] = useState('Supervisor');
  const [qPv, setQPv] = useState(850);
  const [qQv, setQQv] = useState(2100);
  const [qDv, setQDv] = useState(1250);
  const [qDvAuth, setQDvAuth] = useState(true);
  const [qTarget, setQTarget] = useState(4000);
  const [qVerifyStatus, setQVerifyStatus] = useState<VerificationStatus>('verified');
  const [qNotes, setQNotes] = useState('');

  // Qualification Rule form
  const [rLevel, setRLevel] = useState('');
  const [rVol, setRVol] = useState(4000);
  const [rWindow, setRWindow] = useState('1–12 Months Reference');
  const [rSummary, setRSummary] = useState('');

  // Help Desk state
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketItem | null>(
    supportTickets[0] || null,
  );
  const [messages, setMessages] = useState<SupportMessageItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [ticketStatus, setTicketStatus] = useState<SupportStatus>('In Progress');
  const [ticketAssignee, setTicketAssignee] = useState('');

  // Announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annTitleBn, setAnnTitleBn] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBodyBn, setAnnBodyBn] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important'>('normal');

  useEffect(() => {
    if (!qUserId && members.length > 0) setQUserId(members[0].uid);
  }, [members, qUserId]);

  useEffect(() => {
    if (!selectedTicket) return;
    setTicketStatus(selectedTicket.status);
    setTicketAssignee(selectedTicket.assignedTo || profile?.fullName || '');
    const loadMsgs = async () => {
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            setMessages(await apiListSupportMessages(token, selectedTicket.id));
            return;
          }
        }
        setMessages(await listSupportMessages(selectedTicket.id));
      } catch {
        setMessages([]);
      }
    };
    loadMsgs();
  }, [selectedTicket, profile, authSource, getBearerToken]);

  // =========================================================================
  // MODULE 6: QUALIFICATION MANAGEMENT
  // =========================================================================
  if (section === 'qualification') {
    const handleSaveQualRecord = async (e: React.FormEvent) => {
      e.preventDefault();
      const actorUid = user?.uid || profile?.uid;
      if (!actorUid) return;
      const targetMember = members.find((m) => m.uid === qUserId);
      if (!targetMember) {
        showToast('Select a member first.', 'error');
        return;
      }
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiAdminUpsertQualification(token, {
              userId: targetMember.uid,
              memberName: targetMember.fullName,
              memberIdCode: targetMember.memberId,
              month: qMonth,
              currentQualification: qCurrLevel,
              nextQualification: qNextLevel,
              personalVolume: Number(qPv),
              qualifyingVolume: Number(qQv),
              downlineVolume: Number(qDv),
              downlineAuthorized: qDvAuth,
              targetVolume: Number(qTarget),
              verificationStatus: qVerifyStatus,
              notes: qNotes,
            });
          }
        } else {
          await adminUpsertQualificationRecord(
            {
              userId: targetMember.uid,
              memberName: targetMember.fullName,
              memberIdCode: targetMember.memberId,
              month: qMonth,
              currentQualification: qCurrLevel,
              nextQualification: qNextLevel,
              personalVolume: Number(qPv),
              qualifyingVolume: Number(qQv),
              downlineVolume: Number(qDv),
              downlineAuthorized: qDvAuth,
              targetVolume: Number(qTarget),
              verificationStatus: qVerifyStatus,
              notes: qNotes,
              isDemo: false,
            },
            actorUid,
          );
        }
        showToast(`Qualification record saved for ${targetMember.fullName} (${qMonth}).`, 'success');
        setQNotes('');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
      }
    };

    const handleAddRule = async (e: React.FormEvent) => {
      e.preventDefault();
      const actorUid = user?.uid || profile?.uid;
      if (!actorUid || !rLevel.trim()) return;
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiAdminAddQualificationRule(token, {
              levelName: rLevel.trim(),
              levelNameBn: rLevel.trim(),
              rankOrder: qualRules.length + 1,
              requiredVolume: Number(rVol),
              timeframeLabel: rWindow.trim(),
              requirementsSummary: rSummary.trim(),
              requirementsSummaryBn: rSummary.trim(),
            });
          }
        } else {
          await adminSaveQualificationRule(
            {
              levelName: rLevel.trim(),
              levelNameBn: rLevel.trim(),
              rankOrder: qualRules.length + 1,
              requiredVolume: Number(rVol),
              timeframeLabel: rWindow.trim(),
              requirementsSummary: rSummary.trim(),
              requirementsSummaryBn: rSummary.trim(),
              isDemo: false,
            },
            actorUid,
          );
        }
        showToast('Qualification target guide saved.', 'success');
        setRLevel('');
        setRSummary('');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed saving rule.', 'error');
      }
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Upsert Member Volume Record */}
          <form
            onSubmit={handleSaveQualRecord}
            className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#0B3B24]">
              Update Member Qualification & Monthly Volume
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">Member *</label>
                <select
                  value={qUserId}
                  onChange={(e) => setQUserId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white"
                >
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.fullName} ({m.memberId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Month (YYYY-MM) *
                </label>
                <input
                  type="month"
                  required
                  value={qMonth}
                  onChange={(e) => setQMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Current Qualification
                </label>
                <input
                  type="text"
                  required
                  value={qCurrLevel}
                  onChange={(e) => setQCurrLevel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Next Qualification Target
                </label>
                <input
                  type="text"
                  required
                  value={qNextLevel}
                  onChange={(e) => setQNextLevel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Personal Volume (PV)
                </label>
                <input
                  type="number"
                  min={0}
                  value={qPv}
                  onChange={(e) => setQPv(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Qualifying Volume (QV)
                </label>
                <input
                  type="number"
                  min={0}
                  value={qQv}
                  onChange={(e) => setQQv(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Downline Volume (DV)
                </label>
                <input
                  type="number"
                  min={0}
                  value={qDv}
                  onChange={(e) => setQDv(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Target Volume (VP)
                </label>
                <input
                  type="number"
                  min={1}
                  value={qTarget}
                  onChange={(e) => setQTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Verification Label *
                </label>
                <select
                  value={qVerifyStatus}
                  onChange={(e) => setQVerifyStatus(e.target.value as VerificationStatus)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white"
                >
                  <option value="verified">Admin Verified</option>
                  <option value="manually_entered">Manually Entered (Unverified)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#2E4839] mt-4">
                <input
                  type="checkbox"
                  checked={qDvAuth}
                  onChange={(e) => setQDvAuth(e.target.checked)}
                />
                <span>Authorize Downline Volume visibility for member</span>
              </label>
            </div>

            <input
              type="text"
              value={qNotes}
              onChange={(e) => setQNotes(e.target.value)}
              placeholder="Optional verification note or source statement reference..."
              className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
            />

            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
            >
              Save Qualification Record
            </button>
          </form>

          {/* Add Qualification Rule */}
          <form
            onSubmit={handleAddRule}
            className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#0B3B24]">
              Add Qualification Target Guide
            </h3>
            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                Level / Milestone Name *
              </label>
              <input
                type="text"
                required
                value={rLevel}
                onChange={(e) => setRLevel(e.target.value)}
                placeholder="e.g. World Team"
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Target Volume (VP)
                </label>
                <input
                  type="number"
                  required
                  value={rVol}
                  onChange={(e) => setRVol(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">Window</label>
                <input
                  type="text"
                  required
                  value={rWindow}
                  onChange={(e) => setRWindow(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                Admin Reference Requirements Summary *
              </label>
              <textarea
                rows={3}
                required
                value={rSummary}
                onChange={(e) => setRSummary(e.target.value)}
                placeholder="Clear reference summary maintained by admin..."
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B3B24] hover:bg-[#15803D] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" /> Save Reference Guide
            </button>
          </form>
        </div>

        {/* All Qualification Records Table */}
        <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2EAE4] text-sm font-bold text-[#0B3B24]">
            All Member Qualification Records ({qualRecords.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] font-semibold text-[#3D5748]">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Current → Next</th>
                  <th className="py-3 px-4 text-right">PV</th>
                  <th className="py-3 px-4 text-right">QV</th>
                  <th className="py-3 px-4 text-right">DV</th>
                  <th className="py-3 px-4">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE]">
                {qualRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-3 px-4 font-semibold text-[#0B3B24]">{r.memberName}</td>
                    <td className="py-3 px-4 font-mono">{r.month}</td>
                    <td className="py-3 px-4">
                      {r.currentQualification} → {r.nextQualification}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.personalVolume}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                      {r.qualifyingVolume}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {r.downlineAuthorized ? r.downlineVolume : 'Hidden'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        status={
                          r.verificationStatus === 'verified' ? 'Admin Verified' : 'Manually Entered'
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 7: HELP DESK MANAGEMENT
  // =========================================================================
  if (section === 'helpdesk') {
    const handleAdminReply = async (e: React.FormEvent) => {
      e.preventDefault();
      const actorUid = user?.uid || profile?.uid;
      if (!selectedTicket || !actorUid || !replyText.trim()) return;
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiReplySupportTicket(token, selectedTicket.id, replyText.trim());
            setMessages(await apiListSupportMessages(token, selectedTicket.id));
          }
        } else {
          await replyToSupportTicket({
            ticket: selectedTicket,
            senderId: actorUid,
            senderName: profile?.fullName || 'Portal Admin',
            senderRole: 'admin',
            message: replyText.trim(),
          });
          setMessages(await listSupportMessages(selectedTicket.id));
        }
        setReplyText('');
        showToast('Reply sent and member notified.', 'success');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Reply failed.', 'error');
      }
    };

    const handleUpdateStatus = async () => {
      if (!selectedTicket) return;
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiAdminUpdateSupportTicket(token, selectedTicket.id, {
              status: ticketStatus,
              assignedTo: ticketAssignee,
            });
          }
        } else {
          await adminUpdateSupportTicket(
            selectedTicket.id,
            { status: ticketStatus, assignedTo: ticketAssignee },
            selectedTicket.userId,
            selectedTicket.ticketNumber,
          );
        }
        showToast(`Ticket ${selectedTicket.ticketNumber} updated to ${ticketStatus}.`, 'success');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2EAE4] bg-[#F4F8F5] text-xs font-semibold text-[#3D5748]">
            Member Support Queue ({supportTickets.length})
          </div>
          <div className="divide-y divide-[#EDF2EE] max-h-[560px] overflow-y-auto">
            {supportTickets.map((tk) => (
              <button
                key={tk.id}
                type="button"
                onClick={() => setSelectedTicket(tk)}
                className={`w-full text-left p-4 transition-colors ${
                  selectedTicket?.id === tk.id ? 'bg-[#F2F9F4]' : 'hover:bg-[#FAFDFB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-xs font-semibold text-[#15803D]">
                    {tk.ticketNumber}
                  </span>
                  <StatusLabel status={tk.status} />
                </div>
                <div className="text-sm font-semibold text-[#0B3B24] truncate">{tk.subject}</div>
                <div className="text-xs text-[#4A6355] mt-1">
                  {tk.memberName} · {tk.category}
                </div>
              </button>
            ))}
            {supportTickets.length === 0 && (
              <div className="p-8 text-center text-xs text-[#4A6355]">No support tickets yet.</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          {!selectedTicket ? (
            <div className="p-12 text-center text-sm text-[#4A6355]">
              Select a ticket to respond or update status.
            </div>
          ) : (
            <div className="flex flex-col h-[580px]">
              <div className="p-4 border-b border-[#E2EAE4] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[#15803D]">
                      {selectedTicket.ticketNumber} · {selectedTicket.category}
                    </div>
                    <h4 className="text-sm font-bold text-[#0B3B24]">{selectedTicket.subject}</h4>
                    <div className="text-xs text-[#4A6355]">
                      Member: {selectedTicket.memberName} ({selectedTicket.memberIdCode})
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EDF2EE]">
                  <select
                    value={ticketStatus}
                    onChange={(e) => setTicketStatus(e.target.value as SupportStatus)}
                    className="px-2.5 py-1.5 text-xs border border-[#D4E0D8] rounded-lg bg-white"
                  >
                    {SUPPORT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={ticketAssignee}
                    onChange={(e) => setTicketAssignee(e.target.value)}
                    placeholder="Assigned coordinator"
                    className="px-2.5 py-1.5 text-xs border border-[#D4E0D8] rounded-lg flex-1 min-w-[140px]"
                  />
                  <button
                    type="button"
                    onClick={handleUpdateStatus}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B3B24] hover:bg-[#15803D] rounded-lg"
                  >
                    Update Ticket
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFDFB]">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.senderRole === 'admin' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="text-[11px] text-[#5F7A6A] mb-1">
                      {m.senderName} ({m.senderRole}) · {formatFirestoreDate(m.createdAt)}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.senderRole === 'admin'
                          ? 'bg-[#0B3B24] text-white'
                          : 'bg-white border border-[#DCE6DF] text-[#0F2419]'
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAdminReply}
                className="p-3.5 border-t border-[#E2EAE4] flex items-center gap-2"
              >
                <input
                  type="text"
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write an official admin reply..."
                  className="flex-1 px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" /> Reply
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 8: ANNOUNCEMENT MANAGEMENT
  // =========================================================================
  if (section === 'announcements') {
    const handlePublishAnn = async (e: React.FormEvent) => {
      e.preventDefault();
      const actorUid = user?.uid || profile?.uid;
      if (!actorUid) return;
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiAdminCreateAnnouncement(token, {
              title: annTitle.trim(),
              titleBn: annTitleBn.trim() || annTitle.trim(),
              body: annBody.trim(),
              bodyBn: annBodyBn.trim() || annBody.trim(),
              priority: annPriority,
            });
          }
        } else {
          await adminCreateAnnouncement({
            title: annTitle.trim(),
            titleBn: annTitleBn.trim() || annTitle.trim(),
            body: annBody.trim(),
            bodyBn: annBodyBn.trim() || annBody.trim(),
            priority: annPriority,
            isPublished: true,
            isDemo: false,
            createdBy: actorUid,
          });
        }
        showToast('Announcement published to all member dashboards.', 'success');
        setAnnTitle('');
        setAnnTitleBn('');
        setAnnBody('');
        setAnnBodyBn('');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed publishing announcement.', 'error');
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handlePublishAnn}
          className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#0B3B24]">Publish Bilingual Announcement</h3>
          <input
            type="text"
            required
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Title (English) *"
            className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
          />
          <input
            type="text"
            value={annTitleBn}
            onChange={(e) => setAnnTitleBn(e.target.value)}
            placeholder="Title (Bengali / বাংলা)"
            className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
          />
          <textarea
            required
            rows={3}
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Announcement message (English) *"
            className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
          />
          <textarea
            rows={2}
            value={annBodyBn}
            onChange={(e) => setAnnBodyBn(e.target.value)}
            placeholder="Announcement message (Bengali / বাংলা)"
            className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
          />
          <select
            value={annPriority}
            onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'important')}
            className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white"
          >
            <option value="normal">Normal Priority</option>
            <option value="important">Important Highlight</option>
          </select>
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
          >
            Publish Announcement
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2EAE4] text-sm font-bold text-[#0B3B24]">
            Published Announcements ({announcements.length})
          </div>
          <div className="divide-y divide-[#EDF2EE]">
            {announcements.map((a) => (
              <div key={a.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-[#0B3B24]">
                    {a.title}
                    {a.priority === 'important' && (
                      <span className="ml-2 text-xs text-[#B45309]">· Important</span>
                    )}
                  </div>
                  <p className="text-xs text-[#4A6355] mt-1 leading-relaxed">{a.body}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (authSource === 'local') {
                      const token = await getBearerToken();
                      if (token) await apiAdminDeleteAnnouncement(token, a.id);
                    } else {
                      await adminDeleteAnnouncement(a.id);
                    }
                    showToast('Announcement removed.', 'info');
                    await onRefresh();
                  }}
                  className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 9: REPORTS & ANALYTICS (CSV + PDF EXPORT FOR ALL 5 REPORT TYPES)
  // =========================================================================
  const eventRevenueData = events.map((ev) => {
    const rev = bookings
      .filter((b) => b.eventId === ev.id && b.bookingStatus !== 'cancelled')
      .reduce((sum, b) => sum + b.totalAmount, 0);
    return {
      name: ev.city,
      Booked: ev.bookedSeats,
      Revenue: rev,
    };
  });

  const reportPacks = [
    {
      title: '1. Member Directory Report',
      count: `${members.length} members`,
      desc: 'Full roster with Member ID, email, phone, city, current qualification, and account status.',
      onCsv: () =>
        exportToCsv(
          'herbalife-connect-members',
          ['Member ID', 'Full Name', 'Email', 'Phone', 'City', 'Qualification', 'Status'],
          members.map((m) => [
            m.memberId,
            m.fullName,
            m.email,
            m.phone,
            m.city,
            m.currentQualification,
            m.accountStatus,
          ]),
        ),
      onPdf: () =>
        exportReportToPdf(
          'Member Directory Report',
          `Total Members: ${members.length}`,
          ['Member ID', 'Full Name', 'Email', 'City', 'Qualification', 'Status'],
          members.map((m) => [
            m.memberId,
            m.fullName,
            m.email,
            m.city,
            m.currentQualification,
            m.accountStatus,
          ]),
          'herbalife-connect-members',
        ),
    },
    {
      title: '2. Event Booking Report',
      count: `${bookings.length} bookings`,
      desc: 'Booking IDs, member names, event titles, ticket categories, seats, and confirmation statuses.',
      onCsv: () =>
        exportToCsv(
          'herbalife-connect-bookings',
          ['Booking Code', 'Member', 'Event', 'Category', 'Seats', 'Total (INR)', 'Booking Status', 'Payment Status'],
          bookings.map((b) => [
            b.bookingCode,
            b.memberName,
            b.eventTitle,
            b.categoryName,
            b.quantity,
            b.totalAmount,
            b.bookingStatus,
            b.paymentStatus,
          ]),
        ),
      onPdf: () =>
        exportReportToPdf(
          'Event Booking Report',
          `Total Bookings: ${bookings.length}`,
          ['Booking ID', 'Member', 'Event', 'Seats', 'Amount', 'Status'],
          bookings.map((b) => [
            b.bookingCode,
            b.memberName,
            b.eventTitle,
            b.quantity,
            `INR ${b.totalAmount}`,
            b.bookingStatus,
          ]),
          'herbalife-connect-bookings',
        ),
    },
    {
      title: '3. Payment Verification Report',
      count: `${payments.length} payments`,
      desc: 'All UPI, Cash, and Online payment submissions with UTR references and verification outcomes.',
      onCsv: () =>
        exportToCsv(
          'herbalife-connect-payments',
          ['Booking Code', 'Member', 'Event', 'Method', 'UTR / Ref', 'Amount (INR)', 'Status', 'Admin Note'],
          payments.map((p) => [
            p.bookingCode,
            p.memberName,
            p.eventTitle,
            p.method,
            p.upiTransactionId || '',
            p.amount,
            p.status,
            p.adminNote || '',
          ]),
        ),
      onPdf: () =>
        exportReportToPdf(
          'Payment Verification Report',
          `Total Payments: ${payments.length}`,
          ['Booking ID', 'Member', 'Method', 'UTR', 'Amount', 'Status'],
          payments.map((p) => [
            p.bookingCode,
            p.memberName,
            p.method,
            p.upiTransactionId || '-',
            `INR ${p.amount}`,
            p.status,
          ]),
          'herbalife-connect-payments',
        ),
    },
    {
      title: '4. Qualification Progress Report',
      count: `${qualRecords.length} records`,
      desc: 'Monthly Personal Volume, Qualifying Volume, Downline Volume, and Verified vs. Manual flags.',
      onCsv: () =>
        exportToCsv(
          'herbalife-connect-qualifications',
          ['Member', 'Month', 'Current Level', 'Next Level', 'PV', 'QV', 'DV', 'Verification'],
          qualRecords.map((r) => [
            r.memberName,
            r.month,
            r.currentQualification,
            r.nextQualification,
            r.personalVolume,
            r.qualifyingVolume,
            r.downlineAuthorized ? r.downlineVolume : 'Restricted',
            r.verificationStatus,
          ]),
        ),
      onPdf: () =>
        exportReportToPdf(
          'Qualification Progress Report',
          `Records: ${qualRecords.length}`,
          ['Member', 'Month', 'Level', 'PV', 'QV', 'Verification'],
          qualRecords.map((r) => [
            r.memberName,
            r.month,
            r.currentQualification,
            r.personalVolume,
            r.qualifyingVolume,
            r.verificationStatus,
          ]),
          'herbalife-connect-qualifications',
        ),
    },
    {
      title: '5. Support Ticket Report',
      count: `${supportTickets.length} tickets`,
      desc: 'Help desk ticket log by category, status, assignee, and resolution progress.',
      onCsv: () =>
        exportToCsv(
          'herbalife-connect-support',
          ['Ticket #', 'Member', 'Category', 'Subject', 'Status', 'Assigned To'],
          supportTickets.map((t) => [
            t.ticketNumber,
            t.memberName,
            t.category,
            t.subject,
            t.status,
            t.assignedTo || '',
          ]),
        ),
      onPdf: () =>
        exportReportToPdf(
          'Help Desk Support Report',
          `Total Tickets: ${supportTickets.length}`,
          ['Ticket #', 'Member', 'Category', 'Subject', 'Status'],
          supportTickets.map((t) => [
            t.ticketNumber,
            t.memberName,
            t.category,
            t.subject,
            t.status,
          ]),
          'herbalife-connect-support',
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Analytics Chart */}
      <div className="bg-white border border-[#E2EAE4] rounded-xl p-6">
        <h3 className="text-sm font-bold text-[#0B3B24] mb-4">
          Event Attendance Overview (Seats Booked by City)
        </h3>
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={eventRevenueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A6355' }} />
              <YAxis tick={{ fontSize: 12, fill: '#4A6355' }} />
              <Tooltip />
              <Bar dataKey="Booked" fill="#15803D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5 Exportable Reports */}
      <div className="bg-white border border-[#E2EAE4] rounded-xl divide-y divide-[#EDF2EE]">
        {reportPacks.map((rep) => (
          <div
            key={rep.title}
            className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <div className="text-sm font-bold text-[#0B3B24]">
                {rep.title}{' '}
                <span className="font-mono text-xs font-normal text-[#15803D] ml-2">
                  · {rep.count}
                </span>
              </div>
              <p className="text-xs text-[#4A6355] mt-1">{rep.desc}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={rep.onCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={rep.onPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
