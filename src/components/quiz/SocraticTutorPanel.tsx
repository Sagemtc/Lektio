import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageCircleQuestion,
  Send,
  Sparkles,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { demoSocraticTutorReply } from '@/lib/demo/mastery-demo';
import { formatUserAnswerSummary } from '@/lib/quiz/formatting';
import type { TutorMessage } from '@/lib/schemas/mastery';
import type {
  QuizQuestion,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { askSocraticTutor } from '@/lib/tauri/commands';
import { cn } from '@/lib/utils';

interface SocraticTutorPanelProps {
  question: QuizQuestion;
  userAnswer: UserAnswer;
  language: string;
  generatedBy?: 'gemini' | 'demo';
  sourceExcerpt?: string | null;
}

export function SocraticTutorPanel({
  question,
  userAnswer,
  language,
  generatedBy,
  sourceExcerpt,
}: SocraticTutorPanelProps) {
  const { t } = useI18n();
  const { aiConfig } = useAiAccount();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const useOnlineAi = Boolean(aiConfig?.aiConfigured && generatedBy !== 'demo');

  const quickActions = [
    t.v2Quiz.tutorQuickExplain,
    t.v2Quiz.tutorQuickWhyWrong,
    t.v2Quiz.tutorQuickExample,
  ];

  const sendMessage = async (rawText: string) => {
    const userMessage = rawText.trim();
    if (!userMessage || isLoading) return;

    setOpen(true);
    setError(null);
    setInput('');
    const historySnapshot = messages;
    const optimisticMessages: TutorMessage[] = [
      ...historySnapshot,
      { role: 'user', content: userMessage },
    ];
    setMessages(optimisticMessages);
    setIsLoading(true);

    try {
      const studentAnswer = formatUserAnswerSummary(
        question,
        userAnswer,
        t.quiz.feedback
      );
      const request = {
        question,
        studentAnswer,
        history: historySnapshot,
        userMessage,
        sourceExcerpt: sourceExcerpt ?? question.source.excerpt ?? undefined,
        language,
      };
      const response = useOnlineAi
        ? await askSocraticTutor(request)
        : demoSocraticTutorReply(request);

      setMessages([
        ...optimisticMessages,
        { role: 'assistant', content: response.reply },
      ]);
      setFollowUps(response.followUpPrompts ?? []);
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : t.v2Quiz.tutorError
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mt-4 rounded-[7px] border border-border-subtle bg-surface">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas/60"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-accent-soft text-accent-text">
            <MessageCircleQuestion className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink">
                {t.v2Quiz.askTutor}
              </span>
              {!useOnlineAi && (
                <span className="rounded-[4px] border border-partial-border bg-partial-bg px-1.5 py-0.5 font-mono text-[10px] font-medium text-partial">
                  {t.v2Quiz.tutorOfflineBadge}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-ink-muted">
              {t.v2Quiz.tutorSubtitle}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="space-y-3 border-t border-border-subtle px-4 py-3.5">
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickActions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void sendMessage(prompt)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          )}

          {messages.length > 0 && (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-[7px] px-3.5 py-2.5 text-sm leading-relaxed',
                    msg.role === 'user'
                      ? 'ml-6 border border-accent-border/60 bg-accent-soft text-ink'
                      : 'mr-4 border border-border-subtle bg-canvas text-ink'
                  )}
                >
                  {msg.role === 'assistant' ? (
                    <RichText text={msg.content} />
                  ) : (
                    <p>{msg.content}</p>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="mr-4 inline-flex items-center gap-2 rounded-[7px] border border-border-subtle bg-canvas px-3 py-2 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{t.v2Quiz.tutorThinking}</span>
                </div>
              )}
            </div>
          )}

          {followUps.length > 0 && !isLoading && (
            <div className="flex flex-wrap gap-1.5">
              {followUps.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-full border border-border-subtle bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-border hover:bg-accent-soft hover:text-accent-text"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {error && (
            <p className="rounded-[6px] border border-incorrect-border bg-incorrect-bg px-3 py-2 text-xs text-incorrect">
              {error}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              placeholder={t.v2Quiz.tutorInputPlaceholder}
              className="min-h-9 min-w-0 flex-1 rounded-[6px] border border-border-strong bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || input.trim().length === 0}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.v2Quiz.tutorSend}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
