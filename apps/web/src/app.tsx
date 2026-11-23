// The screens by path. An unknown path says so, never a blank page.
import { ScreenBoundary } from "./ds/boundary.tsx";
import { Notice } from "./ds/notice.tsx";
import { Chat } from "./pages/chat.tsx";
import { ChatStart } from "./pages/chat-start.tsx";
import { Explorer } from "./pages/explorer.tsx";
import { Job } from "./pages/job.tsx";
import { Jobs } from "./pages/jobs.tsx";
import { Landing } from "./pages/landing.tsx";
import { Replay } from "./pages/replay.tsx";
import { Results } from "./pages/results.tsx";
import { Settings } from "./pages/settings.tsx";
import { States } from "./pages/states.tsx";
import { Link, Redirect, useLocation } from "./router.tsx";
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
  // D-059: search is the hiring chat now; old links to the form land there.
  else if (path === "/search") screen = <Redirect to="/chat?lane=hiring" />;
  else if (path === "/results") screen = <Results />;
  else if (path === "/jobs") screen = <Jobs />;
  else if (path.startsWith("/jobs/") && path.length > "/jobs/".length) screen = <Job />;
  else if (path === "/settings") screen = <Settings />;
  else if (path === "/chat") screen = <ChatStart />;
  else if (path.startsWith("/chat/") && path.length > "/chat/".length) screen = <Chat />;
  else if (path === "/explorer") screen = <Explorer />;
  else if (path === "/replay") screen = <Replay />;
  else if (path === "/states") screen = <States />;
  // Leaving a broken screen clears the error; a working one is never remounted by it.
  return (
    <Shell>
      <ScreenBoundary resetKey={path}>{screen}</ScreenBoundary>
    </Shell>
  );
}
