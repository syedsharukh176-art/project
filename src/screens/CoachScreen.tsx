import { useState, useEffect, useCallback, useRef } from 'react';
import { Send, Trash2, Bot, User, ChevronLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { sendChatMessage } from '@/lib/gemini';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ProGate } from '@/components/ui/ProGate';
import { canUseFreeFeature, hasReachedFreeFeatureLimit, recordSuccessfulFeatureUsage } from '@/lib/usage';
import { formatTime } from '@/lib/utils';
import type { AiConversation } from '@/lib/types';

interface CoachScreenProps {
  onBack: () => void;
  onUpgrade: () => void;
}

export function CoachScreen({ onBack, onUpgrade }: CoachScreenProps) {
  const { user, profile } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const coachLocked = !isPro && hasReachedFreeFeatureLimit('aiCoach', user?.id, false);
  const [messages, setMessages] = useState<AiConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchMessages = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('ai_conversations')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(100);
      if (error) throw error;
      setMessages(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    if (!isPro && !canUseFreeFeature('aiCoach', user?.id, false)) {
      onUpgrade();
      return;
    }

    const content = input.trim();
    setInput('');
    setSending(true);

    try {
      const { data: userMsg, error: insertErr } = await supabase
        .from('ai_conversations')
        .insert({ role: 'user', content, status: 'sent' })
        .select()
        .single();
      if (insertErr) throw insertErr;
      setMessages((prev) => [...prev, userMsg]);

      const aiResponse = await sendChatMessage(content, messages, profile);

      const { data: aiMsg, error: aiInsertErr } = await supabase
        .from('ai_conversations')
        .insert({ role: 'assistant', content: aiResponse, status: 'delivered' })
        .select()
        .single();
      if (aiInsertErr) throw aiInsertErr;

      if (!isPro) {
        const recorded = recordSuccessfulFeatureUsage('aiCoach', user?.id, false);
        if (!recorded) {
          onUpgrade();
          return;
        }
      }

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const errorMsg =
        err instanceof Error && err.message.includes('trouble connecting')
          ? err.message
          : 'Sorry, I\'m having trouble connecting right now. Please try again.';
      const { data: errMsg } = await supabase
        .from('ai_conversations')
        .insert({ role: 'assistant', content: errorMsg, status: 'error' })
        .select()
        .single();
      if (errMsg) setMessages((prev) => [...prev, errMsg]);
      showToast('error', errorMsg);
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('ai_conversations')
        .delete()
        .eq('user_id', user.id);
      if (error) throw error;
      setMessages([]);
      showToast('success', 'Conversation cleared');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to clear conversation');
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[radial-gradient(circle_at_70%_0%,rgba(16,185,129,0.08),transparent_24rem)]">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-6 pb-4 border-b border-surface-700/70 bg-surface-950/40 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-surface-800 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
            aria-label="Go back"
          >
            <ChevronLeft size={22} />
          </button>
          <div className="w-9 h-9 rounded-xl bg-brand-500/20 flex items-center justify-center">
            <Bot size={20} className="text-brand-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">AI Coach</h1>
            <p className="text-surface-200 text-xs">Powered by Gemini</p>
          </div>
        </div>
        {isPro && messages.length > 0 && (
          <button
            onClick={handleClear}
            className="w-9 h-9 rounded-full bg-surface-800 flex items-center justify-center text-surface-200 hover:text-error transition-colors"
          >
            <Trash2 size={18} />
          </button>
        )}
      </div>

      {coachLocked ? (
        <div className="flex-1 overflow-y-auto">
          <ProGate
            featureName="AI Coach"
            description="Chat with your AI fitness coach for personalized guidance on workouts, nutrition, and motivation."
            onUpgrade={onUpgrade}
          />
        </div>
      ) : (
        <>
      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3">
            <Spinner size={28} />
            <p className="text-surface-200 text-sm">Loading messages...</p>
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchMessages} />
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<Bot size={32} />}
            title="Start a conversation"
            description="Ask me about workouts, nutrition, motivation, or anything fitness related."
          />
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  msg.role === 'user'
                    ? 'bg-brand-500'
                    : msg.status === 'error'
                      ? 'bg-error/20'
                      : 'bg-surface-800'
                }`}
              >
                {msg.role === 'user' ? (
                  <User size={16} className="text-white" />
                ) : (
                  <Bot size={16} className={msg.status === 'error' ? 'text-error' : 'text-brand-400'} />
                )}
              </div>
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${
                  msg.role === 'user'
                    ? 'bg-brand-500 text-white'
                    : msg.status === 'error'
                      ? 'bg-error/10 border border-error/30 text-surface-100'
                      : 'bg-surface-850 border border-surface-700 text-surface-100'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                <p
                  className={`text-[10px] mt-1 ${
                    msg.role === 'user' ? 'text-white/60' : 'text-surface-200'
                  }`}
                >
                  {formatTime(msg.created_at)}
                </p>
              </div>
            </div>
          ))
        )}
        {sending && (
          <div className="flex gap-2.5">
            <div className="w-8 h-8 rounded-full bg-surface-800 flex items-center justify-center shrink-0">
              <Bot size={16} className="text-brand-400" />
            </div>
            <div className="bg-surface-850 border border-surface-700 rounded-2xl px-4 py-3">
              <Spinner size={16} />
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Input */}
      {!coachLocked && (
      <div className="px-5 py-4 border-t border-surface-800 pb-24">
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Type a message..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            className="input-field flex-1"
            disabled={sending}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sending}
            className="w-12 h-12 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            {sending ? <Spinner size={20} className="text-white" /> : <Send size={20} />}
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
