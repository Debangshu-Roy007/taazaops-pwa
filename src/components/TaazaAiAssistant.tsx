import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { requestTaazaAiChat, type TaazaAiContext } from '../lib/aiClient';
import type { Translations } from '../lib/i18n';
import type { Category, LanguageCode } from '../lib/types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  loggedSummary?: string;
}

interface TaazaAiAssistantProps {
  lang: LanguageCode;
  t: Translations;
  context: TaazaAiContext;
  onLogBatch: (payload: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
    unitPrice?: number;
  }) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const QUICK_PROMPTS = [
  'What is expiring soonest?',
  'How many samosas should I make tomorrow?',
  'Log 25 Rasgulla for 8 hours',
];

function speechLocale(lang: LanguageCode): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'bn') return 'bn-IN';
  return 'en-IN';
}

export function TaazaAiAssistant({
  lang,
  t,
  context,
  onLogBatch,
}: TaazaAiAssistantProps) {
  const [open, setOpen] = useState(false);
  const [speakReply, setSpeakReply] = useState(true);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakOut = (text: string) => {
    if (!speakReply || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechLocale(lang);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore browser TTS restriction errors
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    setVoiceNote('');
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await requestTaazaAiChat({
        message: trimmed,
        language: lang,
        context,
      });

      let loggedSummary: string | undefined;
      if (
        res.logAction.shouldLog &&
        res.logAction.itemName &&
        res.logAction.category &&
        res.logAction.qty &&
        res.logAction.shelfLifeHours
      ) {
        onLogBatch({
          name: res.logAction.itemName,
          category: res.logAction.category,
          hours: res.logAction.shelfLifeHours,
          qty: res.logAction.qty,
          unitPrice: res.logAction.unitPrice,
        });
        loggedSummary = `Logged ${res.logAction.qty} × ${res.logAction.itemName} (${res.logAction.shelfLifeHours}h)`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          loggedSummary,
        },
      ]);
      speakOut(res.reply);
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : 'TaazaAI could not answer right now.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: errText,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceNote('Voice mic is unavailable on this browser. Type your question or command below.');
      return;
    }

    try {
      const rec = new Rec();
      rec.lang = speechLocale(lang);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
        setListening(false);
        if (transcript) {
          void sendMessage(transcript);
        }
      };
      rec.onerror = (ev) => {
        setListening(false);
        setVoiceNote(
          ev.error === 'not-allowed'
            ? 'Microphone permission denied. Type your message instead.'
            : 'Could not hear speech clearly. Try again or type below.'
        );
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setVoiceNote('');
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote('Voice input unavailable right now. Type your message below.');
    }
  };

  return (
    <div className="no-print">
      {open && (
        <section
          role="dialog"
          aria-label={t.taazaAiTitle}
          className="fixed bottom-[8.25rem] md:bottom-20 right-4 md:right-5 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#064E3B] to-[#0F172A] px-4 py-3 text-white">
            <div className="min-w-0">
              <h3 className="text-sm font-bold leading-tight truncate">
                {t.taazaAiTitle}
              </h3>
              <p className="text-[11px] text-emerald-100 truncate">
                Live board, ₹ ROI &amp; voice batch logger
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-pressed={speakReply}
                onClick={() => {
                  const next = !speakReply;
                  setSpeakReply(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                  speakReply
                    ? 'bg-white text-green-800'
                    : 'bg-green-800 text-green-100 hover:bg-green-900'
                }`}
              >
                {speakReply ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {t.speakReply}
              </button>
              <button
                type="button"
                aria-label="Close TaazaAI assistant"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-green-800 text-white hover:bg-green-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50 min-h-[220px]">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs text-slate-600">
                  Ask about expiring trays, ₹ savings, tomorrow&apos;s prep, or say a command to log a batch directly:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-green-200 bg-white px-2.5 py-1.5 text-left text-xs font-semibold text-green-900 hover:bg-green-50 transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#064E3B] text-white font-medium'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.loggedSummary && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-green-50 border border-green-200 px-2 py-1 text-[11px] font-bold text-green-800">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{msg.loggedSummary}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-green-600" aria-hidden="true" />
                <span>Thinking…</span>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {voiceNote && (
            <p className="border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
              {voiceNote}
            </p>
          )}

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-2.5 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Speak voice command'}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition shrink-0 ${
                listening
                  ? 'bg-red-600 text-white'
                  : 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? t.listening : t.askPlaceholder}
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs sm:text-sm text-slate-900 focus:border-green-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={t.send}
              className="inline-flex h-11 px-3 items-center justify-center gap-1 rounded-xl bg-green-600 text-xs font-bold text-white hover:bg-green-700 disabled:opacity-50 shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t.taazaAiTitle}
        className="fixed bottom-[4.5rem] right-4 md:bottom-5 md:right-5 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gradient-to-r from-[#064E3B] to-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-950/30 ring-1 ring-white/25 hover:from-emerald-950 hover:to-emerald-800 active:scale-[0.97] transition"
      >
        <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>TaazaAI</span>
      </button>
    </div>
  );
}
