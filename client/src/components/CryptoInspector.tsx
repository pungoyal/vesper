import { Check, CheckCircle2, Eye, EyeOff, Flame, Lock, Volume2, VolumeX, X } from "lucide-react";
import { useI18n } from "../i18n";
import { translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere } from "../p2p/atmosphere";
import type { ConnectionTelemetry } from "../p2p/protocol";

interface CryptoInspectorProps {
  open: boolean;
  telemetry: ConnectionTelemetry;
  strangerAtmosphere: StrangerAtmosphere | null;
  verifiedByUser: boolean;
  privacyVeil: boolean;
  soundEnabled: boolean;
  elapsed: string;
  onToggleVerified: () => void;
  onTogglePrivacyVeil: () => void;
  onToggleSound: () => void;
  onBurn: () => void;
  onClose: () => void;
}

export function CryptoInspector({
  open,
  telemetry,
  strangerAtmosphere,
  verifiedByUser,
  privacyVeil,
  soundEnabled,
  elapsed,
  onToggleVerified,
  onTogglePrivacyVeil,
  onToggleSound,
  onBurn,
  onClose,
}: CryptoInspectorProps) {
  const { locale, t } = useI18n();
  if (!open) return null;

  const fp = telemetry.fingerprint;

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/50 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label={t("inspectorTitle")}
        className="fixed z-40 inset-x-3 sm:inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:end-6 md:top-[76px] md:w-[340px] max-h-[calc(100dvh-2rem)] overflow-y-auto vesper-scroll bg-[#16181F]/95 backdrop-blur-xl border border-white/[0.1] rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)] animate-panel-in"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-[#34D399] shrink-0" />
            <h2 className="text-[15px] font-medium text-[#F3F2EE] truncate">
              {t("inspectorTitle")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("inspectorCloseAria")}
            className="flex items-center justify-center w-8 h-8 -me-1 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Transport & Latency */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorTransport")}</span>
          <div className="flex items-center gap-2 min-w-0">
            {telemetry.rttMs !== null && (
              <span
                className="font-mono text-[11px] text-[#8A8F9B] tabular-nums shrink-0"
                dir="ltr"
              >
                {telemetry.rttMs} ms
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-[#34D399]/10 border border-[#34D399]/25 font-mono text-[10.5px] sm:text-[11px] text-[#34D399] whitespace-nowrap">
              {t(telemetry.transport)}
            </span>
          </div>
        </div>

        {/* Signaling Socket State */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorSignaling")}</span>
          <span
            className={`font-mono text-[11px] ${
              telemetry.signalingClosed ? "text-[#34D399]" : "text-[#8A8F9B]"
            }`}
          >
            {telemetry.signalingClosed
              ? t("inspectorSignalingClosed")
              : t("inspectorSignalingActive")}
          </span>
        </div>

        {/* Cipher Suite */}
        <div className="flex flex-col gap-1.5 pt-3 border-t border-white/[0.07]">
          <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorCipherSuite")}</span>
          <p className="font-mono text-[11px] text-[#C5C8D0] leading-relaxed" dir="ltr">
            {telemetry.cipherSuite}
          </p>
        </div>

        {/* Short Authentication String */}
        <div className="flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-xl bg-[#0D0E12]/90 border border-white/[0.07] text-center">
          <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorSasHeading")}</span>
          <output
            dir="ltr"
            className="text-[22px] sm:text-[26px] tracking-[0.16em] sm:tracking-[0.22em] py-1 select-all block whitespace-nowrap"
          >
            {fp ? fp.emojis.join(" ") : "— — — —"}
          </output>
          <div
            dir="ltr"
            className="font-mono text-[13px] font-medium text-[#34D399] tracking-[0.12em] select-all"
          >
            {fp ? fp.hex : "----"}
          </div>
          <p className="text-[12px] leading-relaxed text-[#8A8F9B]">{t("inspectorSasDesc")}</p>

          <button
            type="button"
            onClick={onToggleVerified}
            className={`mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full font-mono text-[11px] border transition-all duration-150 cursor-pointer ${
              verifiedByUser
                ? "bg-[#34D399]/15 border-[#34D399]/40 text-[#34D399]"
                : "bg-transparent border-white/[0.09] text-[#8A8F9B] hover:text-[#F3F2EE] hover:border-white/[0.18]"
            }`}
          >
            {verifiedByUser ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t("inspectorCodeMatched")}</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{t("inspectorMarkVerified")}</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile Quick Controls (Privacy Veil & Sound parity with desktop header) */}
        <div className="grid grid-cols-2 gap-2 sm:hidden">
          <button
            type="button"
            onClick={() => {
              onTogglePrivacyVeil();
              onClose();
            }}
            aria-pressed={privacyVeil}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border font-mono text-[11px] transition-colors cursor-pointer ${
              privacyVeil
                ? "bg-[#E6A960]/12 border-[#E6A960]/35 text-[#F4BE7C]"
                : "bg-[#0D0E12]/80 border-white/[0.08] text-[#C5C8D0]"
            }`}
          >
            {privacyVeil ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{privacyVeil ? t("inspectorVeilOn") : t("inspectorPrivacyVeil")}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-white/[0.08] bg-[#0D0E12]/80 font-mono text-[11px] text-[#C5C8D0] transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#8A8F9B]" />
            )}
            <span>{soundEnabled ? t("inspectorSoundOn") : t("inspectorSoundOff")}</span>
          </button>
        </div>

        {/* Volatile Memory & Encrypted Frame Telemetry */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between md:hidden">
            <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorElapsed")}</span>
            <span className="font-mono text-[11px] text-[#C5C8D0] tabular-nums" dir="ltr">
              {elapsed}
            </span>
          </div>
          {strangerAtmosphere && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorStranger")}</span>
              <span className="font-mono text-[11px] text-[#E6A960] truncate">
                {formatAtmosphere(strangerAtmosphere, locale, (v) => translateVibe(v, t))}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorFrames")}</span>
            <span className="font-mono text-[11px] text-[#C5C8D0] tabular-nums">
              {telemetry.encryptedFrames}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#666B77]">{t("inspectorStorage")}</span>
            <span className="font-mono text-[11px] text-[#C5C8D0]">
              {t("inspectorStorageValue")}
            </span>
          </div>
        </div>

        {/* Burn & Disconnect Action */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onBurn();
          }}
          className="w-full py-2.5 px-4 rounded-xl border border-white/[0.08] text-[#F87171]/90 hover:text-[#FCA5A5] hover:bg-[#F87171]/10 hover:border-[#F87171]/35 text-[13px] font-medium flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
        >
          <Flame className="w-4 h-4" />
          <span>{t("inspectorBurn")}</span>
        </button>
      </aside>
    </>
  );
}
