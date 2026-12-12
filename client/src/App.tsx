import { useState } from "react";
import { useVesperSession } from "./p2p/useVesperSession";
import { LandingView } from "./components/LandingView";
import { SearchingView } from "./components/SearchingView";
import { ChatView } from "./components/ChatView";
import { SecurityModal } from "./components/SecurityModal";

export function App() {
  // Strictly in-memory UI preferences — zero localStorage/cookies.
  // Privacy first: coarse atmosphere sharing is OFF by default.
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [shareAtmosphere, setShareAtmosphere] = useState(false);
  const [relayOnly, setRelayOnly] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  const session = useVesperSession({
    soundEnabled,
    shareAtmosphere,
    relayOnly,
  });

  const isSearching =
    session.phase === "waiting" ||
    session.phase === "connecting" ||
    session.phase === "handshaking";

  const isChatting = session.phase === "connected" || session.phase === "disconnected";

  return (
    <>
      {session.phase === "idle" && (
        <LandingView
          matchingCount={session.matchingCount}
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
          onStartMatch={session.findStranger}
        />
      )}

      {isSearching && (
        <SearchingView
          phase={session.phase}
          matchingCount={session.matchingCount}
          poolReachable={session.poolReachable}
          soundEnabled={soundEnabled}
          statusNote={session.statusNote}
          modalOpen={securityOpen}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onCancel={session.cancelSearch}
        />
      )}

      {isChatting && (
        <ChatView
          phase={session.phase}
          messages={session.messages}
          strangerTyping={session.strangerTyping}
          strangerAtmosphere={session.strangerAtmosphere}
          telemetry={session.telemetry}
          statusNote={session.statusNote}
          soundEnabled={soundEnabled}
          verifiedByUser={session.verifiedByUser}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onToggleVerified={() => session.setVerifiedByUser(!session.verifiedByUser)}
          onSendMessage={session.sendMessage}
          onTyping={session.notifyTyping}
          onNextStranger={session.nextStranger}
          onBurn={session.burnAndDisconnect}
        />
      )}

      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
    </>
  );
}
