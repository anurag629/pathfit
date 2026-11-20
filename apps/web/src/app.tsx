// The screens by path. Each screen is built in its own P08 step; until then its path shows
// what's coming, never a blank page.
import { Notice } from "./ds/notice.tsx";
import { Chat } from "./pages/chat.tsx";
import { ChatStart } from "./pages/chat-start.tsx";
import { Landing } from "./pages/landing.tsx";
import { Results } from "./pages/results.tsx";
import { Search } from "./pages/search.tsx";
import { Settings } from "./pages/settings.tsx";
import { Link, useLocation } from "./router.tsx";
import { Shell } from "./shell.tsx";

function Pending({ title }: { title: string }) {
  return (
    <main className="page">
      <Notice kind="empty" title={`${title} is next in the build`}>
        <p className="pf-notice__hint">
          This screen is designed and approved, and lands in a later P08 step.{" "}
          <Link to="/">Back to the start</Link>
        </p>
      </Notice>
    </main>
  );
}

function NotFound() {
  return (
    <main className="page">
      <Notice kind="error" code="not_found" action={<Link to="/">Back to the start</Link>} />
    </main>
  );
}

const PENDING: Record<string, string> = {
  "/explorer": "The explorer",
  "/replay": "The replay",
};

export function App() {
  const { path } = useLocation();
  const base = `/${path.split("/")[1] ?? ""}`;
  let screen = <NotFound />;
  if (path === "/") screen = <Landing />;
  else if (path === "/search") screen = <Search />;
  else if (path === "/results") screen = <Results />;
  else if (path === "/settings") screen = <Settings />;
  else if (path === "/chat") screen = <ChatStart />;
  else if (path.startsWith("/chat/") && path.length > "/chat/".length) screen = <Chat />;
  else if (PENDING[base]) screen = <Pending title={PENDING[base]} />;
  return <Shell>{screen}</Shell>;
}
