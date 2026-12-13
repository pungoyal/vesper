import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useI18n } from "../i18n";
import { translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere } from "../p2p/atmosphere";
import type { ConnectionTelemetry } from "../p2p/protocol";
import { useTheme } from "../theme";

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
  const { theme, toggleTheme } = useTheme();
  if (!open) return null;

  const fp = telemetry.fingerprint;

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-night-inlay/45 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label={t("inspectorTitle")}
        className="fixed z-40 inset-x-3 sm:inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:end-6 md:top-[76px] md:w-[340px] max-h-[calc(100dvh-2rem)] overflow-y-auto vesper-scroll vesper-modal rounded-2xl p-5 sm:p-6 flex flex-col gap-4 animate-panel-in"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-verdigris shrink-0" />
            <h2 className="text-[15px] font-medium text-ink truncate">{t("inspectorTitle")}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("inspectorCloseAria")}
            className="flex items-center justify-center w-8 h-8 -me-1 rounded-full text-slate hover:text-ink hover:bg-linen-subtle transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Transport & Latency */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-muted">{t("inspectorTransport")}</span>
          <div className="flex items-center gap-2 min-w-0">
            {telemetry.rttMs !== null && (
              <span className="font-mono text-[11px] text-slate tabular-nums shrink-0" dir="ltr">
                {telemetry.rttMs} ms
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-verdigris-soft border border-verdigris/30 font-mono text-[10.5px] sm:text-[11px] text-verdigris whitespace-nowrap">
              {t(telemetry.transport)}
            </span>
          </div>
        </div>

        {/* Signaling Socket State */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-muted">{t("inspectorSignaling")}</span>
          <span
            className={`font-mono text-[11px] ${
              telemetry.signalingClosed ? "text-verdigris" : "text-slate"
            }`}
          >
            {telemetry.signalingClosed
              ? t("inspectorSignalingClosed")
              : t("inspectorSignalingActive")}
          </span>
        </div>

        {/* Cipher Suite */}
        <div className="flex flex-col gap-1.5 pt-3 border-t border-hairline">
          <span className="font-mono text-[11px] text-muted">{t("inspectorCipherSuite")}</span>
          <p className="font-mono text-[11px] text-ink/85 leading-relaxed" dir="ltr">
            {telemetry.cipherSuite}
          </p>
        </div>

        {/* Short Authentication String */}
        <div className="flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-xl bg-linen-subtle/80 border border-hairline text-center">
          <span className="font-mono text-[11px] text-muted">{t("inspectorSasHeading")}</span>
          <output
            dir="ltr"
            className="text-[22px] sm:text-[26px] tracking-[0.16em] sm:tracking-[0.22em] py-1 select-all block whitespace-nowrap"
          >
            {fp ? fp.emojis.join(" ") : "— — — —"}
          </output>
          <div
            dir="ltr"
            className="font-mono text-[13px] font-medium text-verdigris tracking-[0.12em] select-all"
          >
            {fp ? fp.hex : "----"}
          </div>
          <p className="text-[12px] leading-relaxed text-slate">{t("inspectorSasDesc")}</p>

          <button
            type="button"
            onClick={onToggleVerified}
            className={`mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full font-mono text-[11px] border transition-all duration-150 cursor-pointer ${
              verifiedByUser
                ? "bg-verdigris-soft border-verdigris/40 text-verdigris"
                : "bg-linen border-hairline-strong text-slate hover:text-ink"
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

        {/* Mobile Quick Controls (Veil, Sound, Day/Night Theme) */}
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
                ? "bg-wax-soft border-wax/40 text-wax"
                : "bg-paper border-hairline text-ink"
            }`}
          >
            {privacyVeil ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{privacyVeil ? t("inspectorVeilOn") : t("inspectorPrivacyVeil")}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-hairline bg-paper font-mono text-[11px] text-ink transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-verdigris" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate" />
            )}
            <span>{soundEnabled ? t("inspectorSoundOn") : t("inspectorSoundOff")}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            className="col-span-2 inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-hairline bg-paper font-mono text-[11px] text-ink transition-colors cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-wax" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-twilight" />
            )}
            <span>{theme === "dark" ? "Twilight Paper" : "Celestial Indigo"}</span>
          </button>
        </div>

        {/* Volatile Memory & Encrypted Frame Telemetry */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between md:hidden">
            <span className="font-mono text-[11px] text-muted">{t("inspectorElapsed")}</span>
            <span className="font-mono text-[11px] text-ink tabular-nums" dir="ltr">
              {elapsed}
            </span>
          </div>
          {strangerAtmosphere && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-muted">{t("inspectorStranger")}</span>
              <span className="font-mono text-[11px] text-wax truncate">
                {formatAtmosphere(strangerAtmosphere, locale, (v) => translateVibe(v, t))}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted">{t("inspectorFrames")}</span>
            <span className="font-mono text-[11px] text-ink tabular-nums">
              {telemetry.encryptedFrames}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted">{t("inspectorStorage")}</span>
            <span className="font-mono text-[11px] text-ink">{t("inspectorStorageValue")}</span>
          </div>
        </div>

        {/* Burn & Disconnect Action */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onBurn();
          }}
          className="w-full py-2.5 px-4 rounded-xl border border-wax/35 text-wax hover:bg-wax hover:text-wax-ink text-[13px] font-medium flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
        >
          <Flame className="w-4 h-4" />
          <span>{t("inspectorBurn")}</span>
        </button>
      </aside>
    </>
  );
}
