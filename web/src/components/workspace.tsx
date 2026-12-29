"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useReducer,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAX_COMPARE, toggle } from "@/domain/catalog";

import { update, type Application, type Action } from "@/domain/planner";
type Plan = {
  saved: string[];
  selected: string[];
  save: (id: string) => void;
  setComparison: (ids: string[]) => void;
  select: (id: string) => void;
  plans: Application[];
  dispatch: React.Dispatch<Action>;
};
const State = createContext<Plan | null>(null);
export function usePlan() {
  const value = useContext(State);
  if (!value) throw Error("Missing preview workspace");
  return value;
}
const links = [
  ["/colleges", "Colleges"],
  ["/scholarships", "Scholarships"],
  ["/compare", "Compare"],
  ["/admissions", "Guides"],
  ["/app/colleges", "My plan"],
  ["/app/settings", "Settings"],
];
function Brand() {
  return (
    <Link className="brand" href="/" aria-label="EGER home">
      <span className="mark" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      eger
    </Link>
  );
}
function Navigation({
  mobile = false,
  connected = false,
}: {
  mobile?: boolean;
  connected?: boolean;
}) {
  const path = usePathname();
  return (
    <nav
      aria-label={mobile ? "Mobile" : "Main"}
      className={mobile ? "mobile-nav" : ""}
    >
      {links.slice(0, mobile ? 6 : 4).map(([url, label]) => (
        <Link
          href={connected && url === "/app/colleges" ? "/student" : url}
          key={url}
          aria-current={path === url ? "page" : undefined}
        >
          {mobile && label === "Scholarships" ? "Funding" : label}
        </Link>
      ))}
    </nav>
  );
}
export function Workspace({
  children,
  connected = false,
  ownerStage = false,
}: {
  children: React.ReactNode;
  ownerStage?: boolean;
  connected?: boolean;
}) {
  const path = usePathname(),
    student = path.startsWith("/app/"),
    staff = path.startsWith("/staff/");
  const [theme, setTheme] = useState("system"),
    [saved, setSaved] = useState<string[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [plans, dispatch] = useReducer(update, [] as Application[]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      document.body.dataset.theme =
        theme === "dark" || (theme === "system" && media.matches)
          ? "onyx"
          : "light";
    }
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  const appearance = (
    <label className="theme-control">
      <span>Appearance</span>
      <select
        aria-label="Appearance"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
  const content = (
    <>
      <main id="public-content" tabIndex={-1}>
        {children}
      </main>
      <p className="bottom-note">
        {path === "/account" ||
        path === "/student" ||
        path === "/sign-in" ||
        path === "/staff/workspace" ||
        path === "/student/tests" ||
        path === "/student/privacy" ? (
          "Fictional accounts only in isolated tests. No submissions."
        ) : (
          <>
            {connected && !student && !staff
              ? "Fictional reviewed catalog only. No submissions. Use the isolated student desk to save a plan."
              : "Fictional Fall 2027 records only. No accounts, submissions or saved progress after reload. Refresh clears this preview."}
          </>
        )}
      </p>
    </>
  );
  return (
    <State.Provider
      value={{
        saved,
        selected,
        plans,
        dispatch,
        save: (id) => setSaved((s) => toggle(s, id)),
        setComparison: setSelected,
        select: (id) =>
          setSelected((s) =>
            !/^[a-z][a-z0-9-]{1,55}$/.test(id)
              ? s
              : s.includes(id)
                ? s.filter((x) => x !== id)
                : s.length < MAX_COMPARE
                  ? [...s, id]
                  : s,
          ),
      }}
    >
      <a className="skip" href="#public-content">
        Skip to content
      </a>
      <div className="preview">
        <strong>{ownerStage ? "PRIVATE STAGING" : "STUDIO / 04.4"}</strong>{" "}
        {ownerStage ? "Fictional records · owner rehearsal" : connected
          ? "Isolated fictional catalog"
          : "Fictional preview · local only"}{" "}
        <Link href="/">Discover</Link>
        <Link href="/tests">Tests</Link> {ownerStage ? <form method="post" action="/logout"><button type="submit">Sign out</button></form> : <><Link href="/sign-in">Account</Link><Link href="/staff/content">Staff preview</Link></>}
      </div>
      {student ? (
        <div className="app-shell">
          <aside className="rail">
            <Brand />
            <div className="label">Workspace</div>
            <Link href="/app/colleges">My plan ({plans.length})</Link>
            <Navigation connected={connected} />
            <Link href="/app/settings">Privacy settings</Link>
          </aside>
          <div className="desk">
            <header className="appbar">
              <Link href="/">← Discover</Link>
              {appearance}
            </header>
            <div className="appmain">{content}</div>
          </div>
        </div>
      ) : (
        <>
          <header className={staff ? "staff-top" : "site-top"}>
            <div className={staff ? "wrap" : "top wrap"}>
              <Brand />
              {staff ? (
                <Link href="/staff/content">Editorial preview</Link>
              ) : (
                <Navigation connected={connected} />
              )}
              <div className="top-actions">
                {appearance}
                {!staff && (
                  <Link
                    className="button dark"
                    href={connected ? "/student" : "/app/colleges"}
                  >
                    Student desk ↗
                  </Link>
                )}
              </div>
            </div>
          </header>
          <div className="wrap content">{content}</div>
        </>
      )}
      {!staff && <Navigation mobile connected={connected} />}
    </State.Provider>
  );
}
