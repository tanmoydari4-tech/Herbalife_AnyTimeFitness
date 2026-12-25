import React, { useState, useEffect } from 'react';
import {
  SupportTicketItem,
  SupportMessageItem,
  SupportCategory,
  SUPPORT_CATEGORIES,
} from '../../types';
import { useApp } from '../../context/AppContext';
import { getT } from '../../i18n/translations';
import {
  createSupportTicket,
  listSupportMessages,
  replyToSupportTicket,
  formatFirestoreDate,
} from '../../services/firestoreService';
import {
  apiCreateSupportTicket,
  apiListSupportMessages,
  apiReplySupportTicket,
} from '../../services/portalApi';
import { StatusLabel } from '../CommonUI';
import { MessageCircle, Paperclip, Plus, Send, X } from 'lucide-react';

interface MemberHelpDeskViewProps {
  tickets: SupportTicketItem[];
  onRefresh: () => Promise<void>;
}

export const MemberHelpDeskView: React.FC<MemberHelpDeskViewProps> = ({
  tickets,
  onRefresh,
}) => {
  const { profile, authSource, getBearerToken, language, settings, showToast } = useApp();
  const t = getT(language);

  const [showNewModal, setShowNewModal] = useState(false);
  const [category, setCategory] = useState<SupportCategory>('Event Booking');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicketItem | null>(
    tickets[0] || null,
  );
  const [messages, setMessages] = useState<SupportMessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (!selectedTicket) {
      setMessages([]);
      return;
    }
    let active = true;
    setLoadingMsgs(true);
    const load = async () => {
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            const msgs = await apiListSupportMessages(token, selectedTicket.id);
            if (active) setMessages(msgs);
            return;
          }
        }
        const msgs = await listSupportMessages(selectedTicket.id);
        if (active) setMessages(msgs);
      } catch {
        if (active) setMessages([]);
      } finally {
        if (active) setLoadingMsgs(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [selectedTicket, authSource, getBearerToken]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !subject.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      let ticketNo = '';
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (!token) throw new Error('Session expired.');
        const res = await apiCreateSupportTicket(token, {
          category,
          subject: subject.trim(),
          description: description.trim(),
          attachmentName: attachmentName.trim(),
        });
        ticketNo = res.ticketNumber;
      } else {
        ticketNo = await createSupportTicket({
          profile,
          category,
          subject: subject.trim(),
          description: description.trim(),
          attachmentName: attachmentName.trim(),
        });
      }
      showToast(`Support ticket ${ticketNo} created successfully.`, 'success');
      setShowNewModal(false);
      setSubject('');
      setDescription('');
      setAttachmentName('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create ticket.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !profile || !replyText.trim()) return;
    setSubmitting(true);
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
          senderId: profile.uid,
          senderName: profile.fullName,
          senderRole: 'member',
          message: replyText.trim(),
        });
        setMessages(await listSupportMessages(selectedTicket.id));
      }
      setReplyText('');
      showToast('Reply sent to Help Desk.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed sending reply.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappHref = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    `Hello Herbalife Connect Support, Member ID: ${profile?.memberId || 'N/A'}. I need help with my account.`,
  )}`;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white border border-[#E2EAE4] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#0B3B24]">Member Help Desk & Ticket Center</h3>
          <p className="text-xs text-[#4A6355] mt-0.5">
            Hours: {settings.supportHours} · {settings.supportEmail}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B3B24] bg-[#EAF4ED] hover:bg-[#D8EBDD] rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#15803D]" />
            <span>{t.landing.whatsappSupport}</span>
          </a>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Create Support Ticket</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Ticket Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2EAE4] bg-[#F4F8F5] text-xs font-semibold text-[#3D5748]">
            Your Support Tickets ({tickets.length})
          </div>
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#4A6355]">
              No support tickets yet. Click "Create Support Ticket" to raise a query.
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2EE] max-h-[520px] overflow-y-auto">
              {tickets.map((tk) => {
                const isSelected = selectedTicket?.id === tk.id;
                return (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => setSelectedTicket(tk)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected ? 'bg-[#F2F9F4]' : 'hover:bg-[#FAFDFB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-mono font-semibold text-[#15803D]">
                        {tk.ticketNumber}
                      </span>
                      <StatusLabel status={tk.status} />
                    </div>
                    <div className="text-sm font-semibold text-[#0B3B24] truncate">
                      {tk.subject}
                    </div>
                    <div className="text-xs text-[#4A6355] mt-1">
                      {tk.category} · {formatFirestoreDate(tk.createdAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Conversation Thread */}
        <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          {!selectedTicket ? (
            <div className="p-12 text-center text-sm text-[#4A6355]">
              Select a support ticket from the left to view conversation history and reply.
            </div>
          ) : (
            <div className="flex flex-col h-[540px]">
              <div className="px-5 py-4 border-b border-[#E2EAE4] flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#4A6355] mb-1">
                    <span className="font-mono font-semibold text-[#15803D]">
                      {selectedTicket.ticketNumber}
                    </span>
                    <span>·</span>
                    <span>{selectedTicket.category}</span>
                    {selectedTicket.attachmentName && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[#0B3B24]">
                          <Paperclip className="w-3 h-3" /> {selectedTicket.attachmentName}
                        </span>
                      </>
                    )}
                  </div>
                  <h4 className="text-base font-bold text-[#0B3B24]">{selectedTicket.subject}</h4>
                </div>
                <StatusLabel status={selectedTicket.status} />
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FAFDFB]">
                {loadingMsgs ? (
                  <div className="text-xs text-[#4A6355]">Loading conversation...</div>
                ) : messages.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white border border-[#E2EAE4] text-sm text-[#0F2419]">
                    {selectedTicket.description}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.senderRole === 'member';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[11px] text-[#5F7A6A] mb-1 px-1">
                          {m.senderName} ({m.senderRole === 'admin' ? 'Administrator' : 'You'}) ·{' '}
                          {formatFirestoreDate(m.createdAt)}
                        </div>
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                            isMe
                              ? 'bg-[#0B3B24] text-white'
                              : 'bg-white border border-[#DCE6DF] text-[#0F2419]'
                          }`}
                        >
                          {m.message}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedTicket.status !== 'Closed' ? (
                <form
                  onSubmit={handleSendReply}
                  className="p-4 border-t border-[#E2EAE4] bg-white flex items-center gap-3"
                >
                  <input
                    type="text"
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply to the support team..."
                    className="flex-1 px-3.5 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                </form>
              ) : (
                <div className="px-5 py-3 border-t border-[#E2EAE4] bg-[#F4F8F5] text-xs text-[#4A6355]">
                  This ticket is closed. Open a new ticket if you need further assistance.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTicket}
            className="bg-white border border-[#DCE6DF] rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B3B24]">Create Support Ticket</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-[#4A6355] hover:text-[#0B3B24]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportCategory)}
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white focus:outline-none focus:border-[#15803D]"
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">Subject *</label>
              <input
                type="text"
                required
                minLength={3}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                Describe Your Problem *
              </label>
              <textarea
                required
                minLength={5}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include booking ID, UPI transaction reference, or relevant details..."
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                Supporting Document (Optional)
              </label>
              <input
                type="file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setAttachmentName(file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : '');
                }}
                className="w-full text-xs text-[#4A6355] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#D4E0D8] file:text-xs file:font-semibold file:bg-[#F4F8F5] file:text-[#0B3B24]"
              />
              {attachmentName && (
                <p className="text-[11px] text-[#15803D] mt-1">Attached: {attachmentName}</p>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-medium text-[#4A6355]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
