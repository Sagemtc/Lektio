'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuthSource } from '@/lib/auth/session';
import { interpolate } from '@/lib/i18n';
import { useI18n } from './AppProviders';

export interface AiAccountConfig {
  aiConfigured: boolean;
  authSource: AuthSource;
  keyHint: string | null;
  ownerEmail: string | null;
  model: string;
  availableModels: string[];
  serverRequiresLogin: boolean;
  ownerPasscodeEnabled: boolean;
  googleOAuthEnabled: boolean;
  serverHasKey: boolean;
}

interface AiAccountDialogProps {
  open: boolean;
  config: AiAccountConfig | null;
  initialNotice?: string | null;
  onClose: () => void;
  onUpdated: (next: AiAccountConfig) => void;
}

export function AiAccountDialog({
  open,
  config,
  initialNotice,
  onClose,
  onUpdated,
}: AiAccountDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [customModel, setCustomModel] = useState<string | null>(null);
  const selectedModel =
    customModel ?? config?.model ?? 'gemini-3.5-flash-lite';
  const [passcode, setPasscode] = useState('');

  const [submitting, setSubmitting] = useState<
    'key' | 'owner' | 'model' | 'disconnect' | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    setError(null);
    setSuccessMsg(null);
    setCustomModel(null);
    onClose();
  };

  const handleConnectKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting('key');

    try {
      const res = await fetch('/api/auth/ai-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'connect_key',
          apiKey,
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not verify Gemini API key.');
        return;
      }
      setApiKey('');
      setCustomModel(null);
      setSuccessMsg(t.aiDialog.connectedSuccess);
      onUpdated(data);
    } catch {
      setError('Network error while verifying your Gemini API key.');
    } finally {
      setSubmitting(null);
    }
  };

  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting('owner');

    try {
      const res = await fetch('/api/auth/ai-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'owner_login',
          passcode,
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Owner sign-in failed.');
        return;
      }
      setPasscode('');
      setCustomModel(null);
      setSuccessMsg(t.aiDialog.ownerSuccess);
      onUpdated(data);
    } catch {
      setError('Network error during owner sign-in.');
    } finally {
      setSubmitting(null);
    }
  };

  const handleUpdateModel = async () => {
    setError(null);
    setSuccessMsg(null);
    setSubmitting('model');

    try {
      const res = await fetch('/api/auth/ai-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_model',
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update model.');
        return;
      }
      setCustomModel(null);
      setSuccessMsg(
        interpolate(t.aiDialog.modelUpdated, { model: data.model })
      );
      onUpdated(data);
    } catch {
      setError('Network error while updating model.');
    } finally {
      setSubmitting(null);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setSuccessMsg(null);
    setSubmitting('disconnect');

    try {
      const res = await fetch('/api/auth/ai-account', {
        method: 'DELETE',
      });
      const data = await res.json();
      setSuccessMsg(t.aiDialog.disconnectedSuccess);
      onUpdated(data);
    } catch {
      setError('Could not disconnect account.');
    } finally {
      setSubmitting(null);
    }
  };

  const models = config?.availableModels ?? [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-carbon',
  ];

  const formatModelLabel = (modelId: string): string => {
    switch (modelId) {
      case 'gemini-3.5-flash-lite':
        return t.aiDialog.modelOptionFlashLite;
      case 'gemini-3.8-flash':
        return t.aiDialog.modelOption38Flash;
      case 'gemini-4-hydrogen':
        return t.aiDialog.modelOption4Hydrogen;
      case 'gemini-4-neon':
        return t.aiDialog.modelOption4Neon;
      case 'gemini-4-carbon':
        return t.aiDialog.modelOption4Carbon;
      default:
        return modelId;
    }
  };

  const isSessionConnected =
    config?.authSource === 'user_key' || config?.authSource === 'owner_session';
  const isAiActive = Boolean(config?.aiConfigured);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ai-account-dialog-title"
      onClose={handleDialogClose}
      className="max-w-[min(32rem,calc(100vw-2rem))]"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <h2
              id="ai-account-dialog-title"
              className="text-lg font-semibold text-ink"
            >
              {t.aiDialog.title}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {t.aiDialog.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t.aiDialog.closeAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {initialNotice && (
            <div
              role="status"
              className="rounded-[6px] border border-partial-border bg-partial-bg p-3 text-xs leading-relaxed text-partial"
            >
              {initialNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-xs text-incorrect"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-ink">{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[6px] border border-correct-border bg-correct-bg p-3 text-xs text-correct"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {isAiActive && (
            <div className="rounded-[7px] border border-correct-border bg-correct-bg p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-correct">
                    {config?.authSource === 'user_key'
                      ? interpolate(t.aiDialog.connectedUserKey, {
                          hint: config.keyHint ?? '',
                        })
                      : config?.authSource === 'owner_session'
                        ? config?.ownerEmail
                          ? interpolate(t.aiDialog.connectedOwnerEmail, {
                              email: config.ownerEmail,
                            })
                          : t.aiDialog.connectedOwner
                        : t.aiDialog.hostModeTitle}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-ink-secondary">
                    {interpolate(t.aiDialog.activeModel, {
                      model: config?.model ?? '',
                    })}
                  </p>
                </div>
                {isSessionConnected && (
                  <button
                    type="button"
                    disabled={submitting === 'disconnect'}
                    onClick={handleDisconnect}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-[5px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.aiDialog.disconnect}</span>
                  </button>
                )}
              </div>

              {config?.authSource === 'server_default' && (
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                  {t.aiDialog.hostModeDesc}
                </p>
              )}

              <div className="mt-3 space-y-2 border-t border-correct-border/60 pt-3">
                <label
                  htmlFor="connected-model-select"
                  className="block text-xs font-medium text-ink"
                >
                  {t.aiDialog.modelLabel}
                </label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    id="connected-model-select"
                    name="model"
                    value={selectedModel}
                    onChange={(e) => {
                      setError(null);
                      setSuccessMsg(null);
                      setCustomModel(e.target.value);
                    }}
                    className="min-h-9 w-full min-w-0 flex-1 truncate rounded-[5px] border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                  >
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {formatModelLabel(m)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      submitting !== null || selectedModel === config?.model
                    }
                    onClick={handleUpdateModel}
                    className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-50"
                  >
                    {submitting === 'model' ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span>{t.aiDialog.savingModel}</span>
                      </>
                    ) : (
                      <span>{t.common.save}</span>
                    )}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-secondary">
                  {t.aiDialog.modelTierHint}
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleConnectKey} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="gemini-api-key"
                className="flex items-center gap-1.5 text-sm font-semibold text-ink"
              >
                <KeyRound className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <span>{t.aiDialog.connectKeyLabel}</span>
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
              >
                <span>{t.aiDialog.getKeyLink}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <div className="relative flex items-center">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                required
                autoComplete="off"
                spellCheck={false}
                placeholder="AIzaSy..."
                aria-describedby="gemini-api-key-note"
                className="min-h-11 w-full rounded-[6px] border border-border-strong bg-surface py-2 pl-3 pr-11 font-mono text-sm text-ink"
              />
              <button
                type="button"
                aria-pressed={showKey}
                aria-label={
                  showKey ? t.aiDialog.hideKeyAria : t.aiDialog.showKeyAria
                }
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-[4px] text-ink-secondary hover:bg-subtle"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div
              id="gemini-api-key-note"
              className="flex items-start gap-2 rounded-[6px] bg-canvas px-3 py-2.5 text-[11px] leading-relaxed text-ink-secondary"
            >
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <span>
                {t.aiDialog.keyFieldNote}{' '}
                <Link
                  href="/legal/datenschutz"
                  onClick={() => dialogRef.current?.close()}
                  className="font-medium text-accent-text underline"
                >
                  {t.aiDialog.privacyDetailsLink}
                </Link>
              </span>
            </div>

            {!isAiActive && (
              <div>
                <label
                  htmlFor="connect-model-select"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  {t.aiDialog.preferredModelLabel}
                </label>
                <select
                  id="connect-model-select"
                  name="model"
                  value={selectedModel}
                  onChange={(e) => {
                    setError(null);
                    setSuccessMsg(null);
                    setCustomModel(e.target.value);
                  }}
                  className="mt-1 min-h-10 w-full min-w-0 max-w-full truncate rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-sm text-ink"
                >
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {formatModelLabel(m)}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
                  {t.aiDialog.modelTierHint}
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting !== null || !apiKey.trim()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-50"
            >
              {submitting === 'key' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t.aiDialog.verifyingKey}</span>
                </>
              ) : (
                <span>{t.aiDialog.verifyAndConnect}</span>
              )}
            </button>
          </form>

          {(config?.googleOAuthEnabled || config?.ownerPasscodeEnabled) && (
            <div className="space-y-3 border-t border-border-subtle pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.aiDialog.ownerSignInHeading}</span>
              </p>

              {config.googleOAuthEnabled && (
                <a
                  href="/api/auth/google/start"
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
                >
                  <span>{t.aiDialog.signInWithGoogle}</span>
                </a>
              )}

              {config.ownerPasscodeEnabled && (
                <form onSubmit={handleOwnerLogin} className="flex gap-2">
                  <label htmlFor="owner-passcode" className="visually-hidden">
                    {t.aiDialog.ownerPasscodePlaceholder}
                  </label>
                  <input
                    id="owner-passcode"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={t.aiDialog.ownerPasscodePlaceholder}
                    autoComplete="current-password"
                    className="min-h-10 min-w-0 flex-1 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-sm text-ink"
                  />
                  <button
                    type="submit"
                    disabled={submitting !== null || !passcode.trim()}
                    className="min-h-10 shrink-0 whitespace-nowrap rounded-[6px] border border-accent-border bg-accent-soft px-3.5 py-1.5 text-sm font-medium text-accent-text hover:bg-accent-soft-hover disabled:opacity-50"
                  >
                    {submitting === 'owner'
                      ? t.aiDialog.checkingPasscode
                      : t.aiDialog.unlock}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
