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
import { AMBIENT_SCENES, type AmbientScene, CHIME_KEYS, type QuestionTier } from "../rituals/types";

interface RitualsTrayProps {
  open: boolean;
  ambientScene: AmbientScene;
  peerCanvasActive: boolean;
  peerMusicActive: boolean;
  onClose: () => void;
  onDealQuestion: (tier: QuestionTier) => void;
  onDealDilemma: (custom?: { optionA: string; optionB: string }) => void;
  onStartStory: () => void;
  onOpenCanvas: () => void;
  onOpenMusic: () => void;
  onSelectAmbient: (scene: AmbientScene) => void;
  onSendChime: (note: number) => void;
}

export function RitualsTray({
  open,
  ambientScene,
  peerCanvasActive,
  peerMusicActive,
  onClose,
  onDealQuestion,
  onDealDilemma,
  onStartStory,
  onOpenCanvas,
  onOpenMusic,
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
        className="absolute bottom-[calc(100%+0.625rem)] inset-x-0 z-30 rounded-2xl vesper-modal p-3 sm:p-3.5 animate-panel-in"
      >
        {subView === "menu" && (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onDealQuestion("deeper");
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-night-inlay text-night-ink border border-white/10 hover:border-wax/60 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <Sparkles className="w-4 h-4 text-wax" />
                <span className="text-[12.5px] font-medium leading-tight">
                  {t("ritualQuestionDeck")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDealDilemma();
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-paper hover:bg-linen-subtle border border-hairline hover:border-verdigris/50 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <EyeOff className="w-4 h-4 text-verdigris" />
                <span className="text-[12.5px] font-medium text-ink leading-tight">
                  {t("ritualBlindReveal")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onStartStory();
                  handleClose();
                }}
                className="flex flex-col items-start gap-2 p-3 rounded-xl bg-paper hover:bg-linen-subtle border border-hairline hover:border-twilight/50 text-start transition-all cursor-pointer active:scale-[0.98]"
              >
                <BookOpen className="w-4 h-4 text-twilight" />
                <span className="text-[12.5px] font-medium text-ink leading-tight">
                  {t("ritualThreeWordStory")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCanvas();
                  handleClose();
                }}
                className={`relative flex flex-col items-start gap-2 p-3 rounded-xl bg-paper hover:bg-linen-subtle border text-start transition-all cursor-pointer active:scale-[0.98] ${
                  peerCanvasActive
                    ? "border-wax/60"
                    : "border-hairline hover:border-hairline-strong"
                }`}
              >
                <Palette className="w-4 h-4 text-wax" />
                <span className="text-[12.5px] font-medium text-ink leading-tight">
                  {t("ritualSharedCanvas")}
                </span>
                {peerCanvasActive && (
                  <span className="absolute top-2.5 end-2.5 w-2 h-2 rounded-full bg-verdigris vesper-verdigris-glow" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenMusic();
                  handleClose();
                }}
                className={`relative flex flex-col items-start gap-2 p-3 rounded-xl bg-paper hover:bg-linen-subtle border text-start transition-all cursor-pointer active:scale-[0.98] ${
                  peerMusicActive ? "border-verdigris/60" : "border-hairline hover:border-wax/50"
                }`}
              >
                <Music2 className="w-4 h-4 text-verdigris" />
                <span className="text-[12.5px] font-medium text-ink leading-tight">
                  {t("ritualMusicLoom")}
                </span>
                {peerMusicActive && (
                  <span className="absolute top-2.5 end-2.5 w-2 h-2 rounded-full bg-verdigris vesper-verdigris-glow" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSubView("ambient")}
                className={`flex flex-col items-start gap-2 p-3 rounded-xl bg-paper hover:bg-linen-subtle border text-start transition-all cursor-pointer active:scale-[0.98] ${
                  ambientScene !== "off"
                    ? "border-twilight/50 text-twilight"
                    : "border-hairline hover:border-twilight/40"
                }`}
              >
                <AudioLines className="w-4 h-4 text-twilight shrink-0" />
                <span className="text-[12.5px] font-medium text-ink leading-tight">
                  {t("ritualAmbientRoom")}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <span className="font-mono text-[10.5px] text-muted truncate">
                {t("ritualEncryptedHint")}
              </span>
              <button
                type="button"
                onClick={() => setSubView("custom-dilemma")}
                className="font-mono text-[10.5px] text-slate hover:text-wax transition-colors cursor-pointer whitespace-nowrap"
              >
                {t("ritualCustomDilemma")}
              </button>
            </div>
          </div>
        )}

        {subView === "ambient" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-twilight">
                <AudioLines className="w-3.5 h-3.5" />
                <span>{t("ritualAmbientRoom")}</span>
              </span>
              <button
                type="button"
                onClick={() => setSubView("menu")}
                aria-label={t("backButton")}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate hover:text-ink hover:bg-linen-subtle cursor-pointer"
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
                        ? "bg-twilight border-twilight text-twilight-ink font-medium"
                        : "bg-paper border-hairline text-ink/85 hover:border-hairline-strong"
                    }`}
                  >
                    {scene === "off" ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : scene === "ember" ? (
                      <Flame className="w-3.5 h-3.5" />
                    ) : (
                      <Music2 className="w-3.5 h-3.5" />
                    )}
                    <span>{sceneName(scene)}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-hairline flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] text-slate">{t("ritualSendChime")}</span>
              <div className="flex items-center gap-1.5" dir="ltr">
                {CHIME_KEYS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onSendChime(idx)}
                    className="w-8 h-8 rounded-full bg-paper border border-hairline-strong hover:bg-wax hover:border-wax hover:text-wax-ink font-mono text-[11px] text-ink transition-all active:scale-90 cursor-pointer"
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
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-verdigris">
                <EyeOff className="w-3.5 h-3.5" />
                <span>{t("ritualCustomDilemma")}</span>
              </span>
              <button
                type="button"
                onClick={() => setSubView("menu")}
                aria-label={t("backButton")}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate hover:text-ink hover:bg-linen-subtle cursor-pointer"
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
                className="rounded-xl bg-paper border border-hairline-strong focus:border-wax outline-none px-3.5 py-2 text-[16px] text-ink placeholder:text-muted"
              />
              <input
                type="text"
                value={optB}
                onChange={(e) => setOptB(e.target.value.slice(0, 140))}
                placeholder={t("ritualOptionBPlaceholder")}
                aria-label={t("ritualOptionBPlaceholder")}
                dir="auto"
                className="rounded-xl bg-paper border border-hairline-strong focus:border-wax outline-none px-3.5 py-2 text-[16px] text-ink placeholder:text-muted"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!optA.trim() || !optB.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-wax hover:bg-wax-hover disabled:bg-linen-subtle disabled:text-muted text-wax-ink text-[13px] font-medium cursor-pointer disabled:cursor-default"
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
