import { ArrowDown, ArrowRight, Info, Laptop, Smartphone, X } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";

interface SecurityModalProps {
  open: boolean;
  onClose: () => void;
}

const MATRIX_ROWS: ReadonlyArray<{
  propertyKey: TranslationKey;
  chatKey: TranslationKey;
  chatTone: string;
  notesKey: TranslationKey;
  notesTone: string;
}> = [
  {
    propertyKey: "securityRowTransport",
    chatKey: "securityRowTransportChat",
    chatTone: "text-ink font-medium",
    notesKey: "securityRowTransportNotes",
    notesTone: "text-ink font-medium",
  },
  {
    propertyKey: "securityRowEncryption",
    chatKey: "securityRowEncryptionChat",
    chatTone: "text-verdigris font-mono text-[12px]",
    notesKey: "securityRowEncryptionNotes",
    notesTone: "text-wax font-mono text-[12px]",
  },
  {
    propertyKey: "securityRowVisibility",
    chatKey: "securityRowVisibilityChat",
    chatTone: "text-slate",
    notesKey: "securityRowVisibilityNotes",
    notesTone: "text-slate",
  },
  {
    propertyKey: "securityRowPersistence",
    chatKey: "securityRowPersistenceBoth",
    chatTone: "text-verdigris font-mono text-[12px]",
    notesKey: "securityRowPersistenceBoth",
    notesTone: "text-verdigris font-mono text-[12px]",
  },
];

export function SecurityModal({ open, onClose }: SecurityModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
    >
      <button
        type="button"
        aria-label={t("securityCloseAria")}
        onClick={onClose}
        className="fixed inset-0 bg-night-inlay/55 backdrop-blur-sm cursor-default"
      />
      <div className="relative z-10 w-full max-w-[660px] max-h-[92dvh] overflow-y-auto vesper-scroll rounded-2xl vesper-modal p-5 sm:p-8 flex flex-col gap-5 sm:gap-6 animate-panel-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.09em] text-verdigris mb-1.5">
              {t("securityEyebrow")}
            </div>
            <h2
              id="security-modal-title"
              className="font-serif text-[26px] sm:text-[32px] leading-[1.15] text-ink"
            >
              {t("securityTitle")}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("securityCloseAria")}
            className="flex items-center justify-center w-9 h-9 -me-1 -mt-1 rounded-full text-slate hover:text-ink hover:bg-tint/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual 3-Node Architecture Flow */}
        <div className="rounded-xl bg-linen-subtle/80 border border-hairline px-4 sm:px-6 py-5 flex flex-col items-center gap-3.5">
          <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-linen border border-hairline text-[13px] text-ink shrink-0">
              <Laptop className="w-3.5 h-3.5 text-wax" />
              <span>{t("securityYourBrowser")}</span>
            </div>

            <div className="flex sm:hidden flex-col items-center gap-1 py-0.5">
              <span className="h-3 w-px bg-verdigris/70" />
              <span className="font-mono text-[10px] tracking-[0.04em] text-verdigris uppercase text-center">
                E2E P2P DTLS + AES-256-GCM
              </span>
              <ArrowDown className="w-3.5 h-3.5 text-verdigris" />
            </div>

            <div className="hidden sm:flex flex-col items-center gap-1 flex-1 min-w-[160px] max-w-[230px]">
              <span className="font-mono text-[10px] tracking-[0.04em] text-verdigris uppercase">
                E2E P2P DTLS + AES-256-GCM
              </span>
              <div className="w-full flex items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-verdigris shrink-0" />
                <span className="h-px flex-1 bg-verdigris/70" />
                <ArrowRight className="w-3.5 h-3.5 text-verdigris -ms-1 shrink-0 rtl:rotate-180" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-linen border border-hairline text-[13px] text-ink shrink-0">
              <Smartphone className="w-3.5 h-3.5 text-twilight" />
              <span>{t("securityStrangerBrowser")}</span>
            </div>
          </div>

          <div className="h-3 border-s border-dashed border-hairline-strong" aria-hidden="true" />

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl sm:rounded-full bg-linen border border-hairline font-mono text-[11px] text-slate text-center">
            <span className="w-1.5 h-1.5 rounded-full bg-muted shrink-0" />
            <span>{t("securitySignalingDrop")}</span>
          </div>
        </div>

        {/* Mobile Stacked 2-Mode Threat Model Cards */}
        <div className="sm:hidden flex flex-col gap-2.5">
          {MATRIX_ROWS.map((row) => (
            <div
              key={row.propertyKey}
              className="rounded-xl bg-linen-subtle/60 border border-hairline p-3.5 flex flex-col gap-2"
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                {t(row.propertyKey)}
              </span>
              <div className="grid grid-cols-1 gap-1.5 text-[12.5px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-slate shrink-0">{t("securityColChatShort")}</span>
                  <span className={`text-end ${row.chatTone}`}>{t(row.chatKey)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-wax shrink-0">{t("securityColNotesShort")}</span>
                  <span className={`text-end ${row.notesTone}`}>{t(row.notesKey)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Scannable 2-Mode Threat Model Matrix */}
        <div className="hidden sm:block rounded-xl bg-linen-subtle/50 border border-hairline overflow-hidden">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-hairline">
                <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-muted font-medium">
                  {t("securityColProperty")}
                </th>
                <th className="py-3 px-4 text-[13px] font-medium text-ink">
                  {t("securityColChat")}
                </th>
                <th className="py-3 px-4 text-[13px] font-medium text-wax">
                  {t("securityColNotes")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-[13px]">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.propertyKey}>
                  <td className="py-3 px-4 text-slate">{t(row.propertyKey)}</td>
                  <td className={`py-3 px-4 ${row.chatTone}`}>{t(row.chatKey)}</td>
                  <td className={`py-3 px-4 ${row.notesTone}`}>{t(row.notesKey)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Honest IP Disclosure Callout */}
        <div className="flex gap-3 p-4 rounded-xl bg-wax-soft border border-wax/25 text-[13px] leading-[1.55]">
          <Info className="w-4 h-4 text-wax shrink-0 mt-0.5" />
          <p className="text-ink/85">
            <strong className="font-medium text-wax">{t("securityIpHeading")}</strong>{" "}
            {t("securityIpBody")}
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <span className="font-mono text-[11px] text-muted">{t("securityFooterMeta")}</span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-full bg-wax hover:bg-wax-hover text-wax-ink text-[13px] font-medium transition-colors cursor-pointer active:scale-95"
          >
            {t("securityGotIt")}
          </button>
        </div>
      </div>
    </div>
  );
}
