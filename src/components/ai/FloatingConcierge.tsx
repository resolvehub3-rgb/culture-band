import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Edit3,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ConciergeAvatar3D } from './ConciergeAvatar3D';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  bookingPreview?: BookingPreview | null;
  sources?: Array<{ title: string; category: string }>;
}

interface BookingPreview {
  serviceId: string;
  packageId?: string | null;
  serviceName: string;
  packageName?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  eventType: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  townCity: string;
  expectedAudienceSize?: number | null;
  additionalRequests?: string | null;
  servicePricePesewas: number;
  additionalChargePesewas: number;
  totalAmountPesewas: number;
  formattedTotal: string;
}

const INITIAL_GREETING: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Akwaaba! I am the Efadzinam Borborbor Band booking concierge. I can help you explore our cultural performances, check published package pricing, answer questions from our approved band handbook, check an existing booking status, or prepare your booking for payment.',
};

const QUICK_PROMPTS = [
  'What performances and prices are available?',
  'Help me book a cultural performance',
  'Tell me about Efadzinam Borborbor Band',
  'Check my booking status',
];

export const FloatingConcierge: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [showBubble, setShowBubble] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_GREETING]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionToken] = useState(() => `sess-${Math.random().toString(36).slice(2)}-${Date.now()}`);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const alreadyDismissed = sessionStorage.getItem('efadzinam_concierge_dismissed') === '1';
    if (alreadyDismissed) return;
    const timer = window.setTimeout(() => {
      setShowBubble(true);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const dismissGreeting = () => {
    setShowBubble(false);
    sessionStorage.setItem('efadzinam_concierge_dismissed', '1');
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        bookingPreview: BookingPreview | null;
        sources: Array<{ title: string; category: string }>;
      }>('/api/ai/chat', {
        method: 'POST',
        body: {
          message: trimmed,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
          sessionToken,
        },
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          bookingPreview: res.bookingPreview,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI concierge.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmPreviewToPayment = async (preview: BookingPreview) => {
    setSubmittingBooking(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ booking: { booking_reference: string } }>('/api/public/bookings', {
        method: 'POST',
        body: {
          customerName: preview.customerName,
          customerPhone: preview.customerPhone,
          customerEmail: preview.customerEmail,
          eventType: preview.eventType,
          serviceId: preview.serviceId,
          packageId: preview.packageId,
          eventDate: preview.eventDate,
          eventTime: preview.eventTime,
          venue: preview.venue,
          townCity: preview.townCity,
          expectedAudienceSize: preview.expectedAudienceSize,
          additionalRequests: preview.additionalRequests,
          source: 'ai_concierge',
        },
      });

      setOpen(false);
      navigate(`/booking/payment?ref=${encodeURIComponent(res.booking.booking_reference)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create booking.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleEditPreview = (preview: BookingPreview) => {
    setOpen(false);
    navigate('/book', { state: { prefill: preview } });
  };

  return (
    <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Efadzinam AI Booking Concierge"
            className="mb-3 flex h-[540px] max-h-[78vh] w-[390px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 bg-[#006D77] px-4 py-3.5 text-white">
              <div className="flex items-center gap-3 min-w-0">
                <ConciergeAvatar3D size={42} interactive={false} />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-white">Amenuveve Concierge</h2>
                  <p className="truncate text-[11px] text-white/80">
                    Efadzinam Borborbor Booking Assistant
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMessages([INITIAL_GREETING]);
                    setErrorMsg(null);
                  }}
                  aria-label="Clear conversation history"
                  className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI concierge"
                  className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto bg-[#F1F8F7]/65 p-4 space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#006D77] text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {msg.sources && msg.sources.length > 0 && (
                    <p className="mt-1 text-[10px] text-slate-500">
                      Grounded in: {msg.sources.map((s) => s.title).join(' · ')}
                    </p>
                  )}

                  {msg.bookingPreview && (
                    <div className="mt-2 w-full rounded-xl border border-[#006D77]/25 bg-white p-3.5 shadow-sm">
                      <p className="text-xs font-bold text-[#006D77]">Booking Summary Preview</p>
                      <dl className="mt-2 space-y-1 text-xs text-slate-700">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Client:</dt>
                          <dd className="font-semibold text-right">{msg.bookingPreview.customerName}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Phone:</dt>
                          <dd className="tabular-nums text-right">{msg.bookingPreview.customerPhone}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Service:</dt>
                          <dd className="font-semibold text-right">
                            {msg.bookingPreview.serviceName}
                            {msg.bookingPreview.packageName ? ` (${msg.bookingPreview.packageName})` : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Schedule:</dt>
                          <dd className="tabular-nums text-right">
                            {msg.bookingPreview.eventDate} · {msg.bookingPreview.eventTime}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Location:</dt>
                          <dd className="text-right">
                            {msg.bookingPreview.venue}, {msg.bookingPreview.townCity}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2 border-t border-slate-200 pt-1.5 mt-1.5">
                          <dt className="font-bold text-slate-900">Total Payable:</dt>
                          <dd className="font-bold text-[#006D77] tabular-nums">
                            {msg.bookingPreview.formattedTotal}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditPreview(msg.bookingPreview!)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={submittingBooking}
                          onClick={() => handleConfirmPreviewToPayment(msg.bookingPreview!)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00B894] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#009c7d] disabled:opacity-60"
                        >
                          {submittingBooking ? 'Creating...' : 'Continue to Payment'}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {messages.length === 1 && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="rounded-lg border border-[#006D77]/20 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-[#006D77] hover:bg-[#006D77] hover:text-white transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {sending && (
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
                  Checking Efadzinam records...
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
            >
              <label htmlFor="ai-concierge-input" className="sr-only">
                Ask about performances, pricing, or booking
              </label>
              <input
                id="ai-concierge-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about services, prices, or booking..."
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#006D77] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#006D77] text-white hover:bg-[#005861] disabled:opacity-50 transition-colors"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher */}
      <div className="flex items-center gap-2.5">
        <AnimatePresence>
          {!open && showBubble && (
            <motion.div
              initial={{ opacity: 0, x: 14, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 14, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="hidden sm:flex items-center gap-2.5 rounded-2xl border border-[#006D77]/15 bg-white px-4 py-2.5 shadow-xl"
            >
              <button
                type="button"
                onClick={() => {
                  setOpen(true);
                  dismissGreeting();
                }}
                className="text-xs font-semibold text-slate-800 hover:text-[#006D77] text-left whitespace-nowrap"
              >
                Hello! 👋 Need help booking a performance?
              </button>
              <button
                type="button"
                onClick={dismissGreeting}
                aria-label="Dismiss greeting"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            setOpen((v) => !v);
            dismissGreeting();
          }}
          aria-label={open ? 'Close booking concierge' : 'Open AI booking concierge'}
          className="rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00B894]/40"
        >
          <ConciergeAvatar3D size={68} />
        </motion.button>
      </div>
    </div>
  );
};
