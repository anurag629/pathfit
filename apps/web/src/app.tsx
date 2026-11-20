// The screens by path. An unknown path says so, never a blank page.
import { Notice } from "./ds/notice.tsx";
import { Chat } from "./pages/chat.tsx";
import { ChatStart } from "./pages/chat-start.tsx";
import { Explorer } from "./pages/explorer.tsx";
import { Landing } from "./pages/landing.tsx";
import { Replay } from "./pages/replay.tsx";
import { Results } from "./pages/results.tsx";
import { Search } from "./pages/search.tsx";
import { Settings } from "./pages/settings.tsx";
import { Link, useLocation } from "./router.tsx";
import { Shell } from "./shell.tsx";

function NotFound() {
  return (
    <main className="page">
      <Notice kind="error" code="not_found" action={<Link to="/">Back to the start</Link>} />
    </main>
  );
}

export function App() {
  const { path } = useLocation();
  let screen = <NotFound />;
  if (path === "/") screen = <Landing />;
  else if (path === "/search") screen = <Search />;
  else if (path === "/results") screen = <Results />;
  else if (path === "/settings") screen = <Settings />;
  else if (path === "/chat") screen = <ChatStart />;
  else if (path.startsWith("/chat/") && path.length > "/chat/".length) screen = <Chat />;
  else if (path === "/explorer") screen = <Explorer />;
  else if (path === "/replay") screen = <Replay />;
  return <Shell>{screen}</Shell>;
}
