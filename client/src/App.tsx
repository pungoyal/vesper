import { useState } from "react";
import { useVesperSession } from "./p2p/useVesperSession";
import { LandingView } from "./components/LandingView";
import { SearchingView } from "./components/SearchingView";
import { ChatView } from "./components/ChatView";
import { SecurityModal } from "./components/SecurityModal";

export function App() {
  // Strictly in-memory UI preferences — zero localStorage/cookies
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [securityOpen, setSecurityOpen] = useState(false);

  const session = useVesperSession(soundEnabled);

  const isSearching =
    session.phase === "waiting" ||
    session.phase === "connecting" ||
    session.phase === "handshaking";

  const isChatting = session.phase === "connected" || session.phase === "disconnected";

  return (
    <>
      {session.phase === "idle" && (
        <LandingView
          onlineCount={session.onlineCount}
          signalingReady={session.signalingReady}
          soundEnabled={soundEnabled}
          modalOpen={securityOpen}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onStartMatch={session.findStranger}
        />
      )}

      {isSearching && (
        <SearchingView
          phase={session.phase}
          onlineCount={session.onlineCount}
          signalingReady={session.signalingReady}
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
