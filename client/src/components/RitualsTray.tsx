import {
  AudioLines,
  BookOpen,
  EyeOff,
  Flame,
  Music2,
  Palette,
  Send,
  Sparkles,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { AMBIENT_SCENES, type AmbientScene, type QuestionTier } from "../rituals/types";

interface RitualsTrayProps {
  open: boolean;
  ambientScene: AmbientScene;
  peerCanvasActive: boolean;
  onClose: () => void;
  onDealQuestion: (tier: QuestionTier) => void;
  onDealDilemma: (custom?: { optionA: string; optionB: string }) => void;
  onStartStory: () => void;
  onOpenCanvas: () => void;
  onSelectAmbient: (scene: AmbientScene) => void;
  onSendChime: (note: number) => void;
}

const CHIME_LABELS = ["D", "E", "F♯", "A", "B"] as const;

export function RitualsTray({
  open,
  ambientScene,
  peerCanvasActive,
  onClose,
  onDealQuestion,
  onDealDilemma,
  onStartStory,
  onOpenCanvas,
  onSelectAmbient,
  onSendChime,
}: RitualsTrayProps) {
  const { t } = useI18n();
  const [subView, setSubView] = useState<"menu" | "ambient" | "custom-dilemma">("menu");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");

  useEffect(() => {
    if (!open) setSubView("menu");
  }, [open]);

  if (!open) return null;

  const sceneName = (scene: AmbientScene) => {
    switch (scene) {
      case "off":
        return t("ritualSceneOff");
      case "rain":
        return t("ritualSceneRain");
      case "ember":
        return t("ritualSceneEmber");
      case "space":
        return t("ritualSceneSpace");
      case "cafe":
        return t("ritualSceneCafe");
    }
  };

  const handleClose = () => {
    setSubView("menu");
    onClose();
  };

  const handleCustomDilemmaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const a = optA.trim();
    const b = optB.trim();
    if (!a || !b) return;
    setOptA("");
    setOptB("");
    setSubView("menu");
    onDealDilemma({ optionA: a, optionB: b });
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-20" onClick={handleClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-label={t("ritualsTrayAria")}
        className="absolute bottom-[calc(100%+0.625rem)] inset-x-0 z-30 rounded-2xl bg-[#16181F]/95 backdrop-blur-xl border border-white/[0.1] p-3 sm:p-3.5 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.8)] animate-panel-in"
      >
        {subView === "menu" && (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => {
                  onDealQuestion("deeper");
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-[#0D0E12]/90 hover:bg-[#1A1D26] border border-white/[0.07] hover:border-[#E6A960]/40 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <Sparkles className="w-4 h-4 text-[#E6A960]" />
                <span className="text-[12.5px] font-medium text-[#F3F2EE] leading-tight">
                  {t("ritualQuestionDeck")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDealDilemma();
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-[#0D0E12]/90 hover:bg-[#1A1D26] border border-white/[0.07] hover:border-[#34D399]/40 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <EyeOff className="w-4 h-4 text-[#34D399]" />
                <span className="text-[12.5px] font-medium text-[#F3F2EE] leading-tight">
                  {t("ritualBlindReveal")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onStartStory();
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-[#0D0E12]/90 hover:bg-[#1A1D26] border border-white/[0.07] hover:border-[#93C5FD]/40 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <BookOpen className="w-4 h-4 text-[#93C5FD]" />
                <span className="text-[12.5px] font-medium text-[#F3F2EE] leading-tight">
                  {t("ritualThreeWordStory")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCanvas();
                  handleClose();
                }}
                className={`relative flex flex-col items-start gap-2 p-3 rounded-xl bg-[#0D0E12]/90 hover:bg-[#1A1D26] border text-start transition-all cursor-pointer active:scale-[0.98] ${
                  peerCanvasActive
                    ? "border-[#E6A960]/50"
                    : "border-white/[0.07] hover:border-white/[0.2]"
                }`}
              >
                <Palette className="w-4 h-4 text-[#FDA4AF]" />
                <span className="text-[12.5px] font-medium text-[#F3F2EE] leading-tight">
                  {t("ritualSharedCanvas")}
                </span>
                {peerCanvasActive && (
                  <span className="absolute top-2.5 end-2.5 w-2 h-2 rounded-full bg-[#34D399] vesper-emerald-glow" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSubView("ambient")}
                className={`col-span-2 sm:col-span-1 flex flex-row sm:flex-col items-center sm:items-start gap-2.5 sm:gap-2 p-3 rounded-xl bg-[#0D0E12]/90 hover:bg-[#1A1D26] border text-start transition-all cursor-pointer active:scale-[0.98] ${
                  ambientScene !== "off"
                    ? "border-[#E6A960]/45 text-[#F4BE7C]"
                    : "border-white/[0.07] hover:border-[#E6A960]/35"
                }`}
              >
                <AudioLines className="w-4 h-4 text-[#E6A960] shrink-0" />
                <span className="text-[12.5px] font-medium text-[#F3F2EE] leading-tight">
                  {t("ritualAmbientRoom")}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <span className="font-mono text-[10.5px] text-[#666B77] truncate">
                {t("ritualEncryptedHint")}
              </span>
              <button
                type="button"
                onClick={() => setSubView("custom-dilemma")}
                className="font-mono text-[10.5px] text-[#8A8F9B] hover:text-[#E6A960] transition-colors cursor-pointer whitespace-nowrap"
              >
                {t("ritualCustomDilemma")}
              </button>
            </div>
          </div>
        )}

        {subView === "ambient" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#E6A960]">
                <AudioLines className="w-3.5 h-3.5" />
                <span>{t("ritualAmbientRoom")}</span>
              </span>
              <button
                type="button"
                onClick={() => setSubView("menu")}
                aria-label={t("backButton")}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AMBIENT_SCENES.map((scene) => {
                const active = ambientScene === scene;
                return (
                  <button
                    key={scene}
                    type="button"
                    onClick={() => onSelectAmbient(scene)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] transition-colors cursor-pointer ${
                      active
                        ? "bg-[#E6A960]/15 border-[#E6A960]/45 text-[#F4BE7C]"
                        : "bg-[#0D0E12] border-white/[0.08] text-[#C5C8D0] hover:border-white/[0.18]"
                    }`}
                  >
                    {scene === "off" ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : scene === "ember" ? (
                      <Flame className="w-3.5 h-3.5 text-[#E6A960]" />
                    ) : (
                      <Music2 className="w-3.5 h-3.5 text-[#34D399]" />
                    )}
                    <span>{sceneName(scene)}</span>
                  </button>
                );
              })}
            </div>

            {/* Journey-inspired pentatonic harmonic chime pads */}
            <div className="pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] text-[#8A8F9B]">{t("ritualSendChime")}</span>
              <div className="flex items-center gap-1.5" dir="ltr">
                {CHIME_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onSendChime(idx)}
                    className="w-8 h-8 rounded-full bg-[#0D0E12] border border-[#E6A960]/30 hover:bg-[#E6A960]/20 hover:border-[#E6A960]/60 font-mono text-[11px] text-[#F4BE7C] transition-all active:scale-90 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {subView === "custom-dilemma" && (
          <form onSubmit={handleCustomDilemmaSubmit} className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#34D399]">
                <EyeOff className="w-3.5 h-3.5" />
                <span>{t("ritualCustomDilemma")}</span>
              </span>
              <button
                type="button"
                onClick={() => setSubView("menu")}
                aria-label={t("backButton")}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={optA}
                onChange={(e) => setOptA(e.target.value.slice(0, 140))}
                placeholder={t("ritualOptionAPlaceholder")}
                aria-label={t("ritualOptionAPlaceholder")}
                dir="auto"
                className="rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#E6A960]/50 outline-none px-3.5 py-2 text-[16px] text-[#F3F2EE] placeholder:text-[#666B77]"
              />
              <input
                type="text"
                value={optB}
                onChange={(e) => setOptB(e.target.value.slice(0, 140))}
                placeholder={t("ritualOptionBPlaceholder")}
                aria-label={t("ritualOptionBPlaceholder")}
                dir="auto"
                className="rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#E6A960]/50 outline-none px-3.5 py-2 text-[16px] text-[#F3F2EE] placeholder:text-[#666B77]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!optA.trim() || !optB.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] text-[13px] font-medium cursor-pointer disabled:cursor-default"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t("ritualSendDilemma")}</span>
              </button>
            </div>
          </form>
        )}
      </aside>
    </>
  );
}
