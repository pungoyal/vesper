import { lazy, Suspense, useEffect, useState } from "react";
import { musicEngine } from "./audio/musicEngine";
import { ChatView } from "./components/ChatView";
import { LandingView } from "./components/LandingView";
import { NotesView } from "./components/NotesView";
import { SearchingView } from "./components/SearchingView";
import { SecurityModal } from "./components/SecurityModal";
import { I18nProvider, useI18n } from "./i18n";
import { useVesperSession } from "./p2p/useVesperSession";
import type { RitualPreset } from "./rituals/types";
import { ThemeProvider } from "./theme";

const AdminDashboard = lazy(() => import("./components/AdminDashboard"));

function VesperChatApp() {
  const { locale } = useI18n();
  // Strictly in-memory UI preferences — zero localStorage/cookies.
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [shareAtmosphere, setShareAtmosphere] = useState(true);
  const [relayOnly, setRelayOnly] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesPreset, setNotesPreset] = useState<RitualPreset | null>(null);
  const [notesInitialDraft, setNotesInitialDraft] = useState<string | undefined>(undefined);
  const [noteReceiptIds, setNoteReceiptIds] = useState<string[]>([]);
  const [pendingRitual, setPendingRitual] = useState<RitualPreset | null>(null);

  useEffect(() => {
    musicEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const session = useVesperSession({
    soundEnabled,
    shareAtmosphere,
    relayOnly,
    locale,
  });

  const isSearching =
    session.phase === "waiting" ||
    session.phase === "connecting" ||
    session.phase === "handshaking";

  const isChatting = session.phase === "connected" || session.phase === "disconnected";

  return (
    <>
      {session.phase === "idle" && !notesOpen && (
        <LandingView
          matchingCount={session.matchingCount}
          notesWaiting={session.notesWaiting}
          poolReachable={session.poolReachable}
          soundEnabled={soundEnabled}
          shareAtmosphere={shareAtmosphere}
          turnAvailable={session.turnAvailable}
          relayOnly={relayOnly}
          modalOpen={securityOpen}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onToggleShareAtmosphere={() => setShareAtmosphere((v) => !v)}
          onToggleRelayOnly={() => setRelayOnly((v) => !v)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onStartMatch={() => {
            setPendingRitual(null);
            session.findStranger();
          }}
          onStartWithRitual={(preset, mode) => {
            if (mode === "async") {
              setNotesPreset(preset);
              setNotesOpen(true);
            } else {
              setPendingRitual(preset);
              session.findStranger();
            }
          }}
          onOpenNotes={(draftText) => {
            setNotesPreset(null);
            setNotesInitialDraft(draftText);
            setNotesOpen(true);
          }}
        />
      )}

      {session.phase === "idle" && notesOpen && (
        <NotesView
          soundEnabled={soundEnabled}
          shareAtmosphere={shareAtmosphere}
          initialPreset={notesPreset}
          initialDraft={notesInitialDraft}
          receiptIds={noteReceiptIds}
          onRecordReceiptId={(id) => setNoteReceiptIds((prev) => [...prev.slice(-15), id])}
          onToggleShareAtmosphere={() => setShareAtmosphere((v) => !v)}
          onBack={() => {
            setNotesOpen(false);
            setNotesPreset(null);
            setNotesInitialDraft(undefined);
          }}
          onStartChat={() => {
            setNotesOpen(false);
            setNotesPreset(null);
            setNotesInitialDraft(undefined);
            setPendingRitual(null);
            session.findStranger();
          }}
        />
      )}

      {isSearching && (
        <SearchingView
          phase={session.phase}
          matchingCount={session.matchingCount}
          notesWaiting={session.notesWaiting}
          excludeNoteIds={noteReceiptIds}
          poolReachable={session.poolReachable}
          soundEnabled={soundEnabled}
          statusNote={session.statusNote}
          pendingRitual={pendingRitual}
          modalOpen={securityOpen}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onSelectPendingRitual={(preset) => setPendingRitual(preset)}
          onClearPendingRitual={() => setPendingRitual(null)}
          onLeaveMessage={() => {
            const preset = pendingRitual;
            setPendingRitual(null);
            session.cancelSearch();
            setNotesPreset(preset);
            setNotesOpen(true);
          }}
          onCancel={() => {
            setPendingRitual(null);
            session.cancelSearch();
          }}
        />
      )}

      {isChatting && (
        <ChatView
          phase={session.phase}
          timeline={session.timeline}
          strangerTyping={session.strangerTyping}
          strangerAtmosphere={session.strangerAtmosphere}
          telemetry={session.telemetry}
          statusNote={session.statusNote}
          soundEnabled={soundEnabled}
          verifiedByUser={session.verifiedByUser}
          canvasStrokes={session.canvasStrokes}
          canvasPromptIdx={session.canvasPromptIdx}
          remoteCursor={session.remoteCursor}
          peerCanvasActive={session.peerCanvasActive}
          musicPattern={session.musicPattern}
          peerMusicActive={session.peerMusicActive}
          ambientScene={session.ambientScene}
          lastChime={session.lastChime}
          pendingRitual={pendingRitual}
          onConsumePendingRitual={() => setPendingRitual(null)}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onToggleVerified={() => session.setVerifiedByUser(!session.verifiedByUser)}
          onSendMessage={session.sendMessage}
          onSendRitual={session.sendRitual}
          onTyping={session.notifyTyping}
          onNextStranger={() => {
            setPendingRitual(null);
            session.nextStranger();
          }}
          onBurn={() => {
            setPendingRitual(null);
            session.burnAndDisconnect();
          }}
        />
      )}

      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
    </>
  );
}

export function App() {
  const isAdminRoute =
    typeof window !== "undefined" &&
    (window.location.pathname === "/admin" || window.location.pathname === "/admin/");

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-[#090A0D]" />}>
        <AdminDashboard />
      </Suspense>
    );
  }

  return (
    <ThemeProvider>
      <I18nProvider>
        <VesperChatApp />
      </I18nProvider>
    </ThemeProvider>
  );
}
