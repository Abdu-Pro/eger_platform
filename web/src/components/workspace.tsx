"use client";
import { createContext, useContext, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toggle } from "@/domain/catalog";

type Plan = {
  saved: string[];
  selected: string[];
  save: (id: string) => void;
  select: (id: string) => void;
  targets: Record<string, string>;
  setTarget: (id: string, value: string) => void;
  done: string[];
  check: (id: string) => void;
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
function Navigation({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  return (
    <nav
      aria-label={mobile ? "Mobile" : "Main"}
      className={mobile ? "mobile-nav" : ""}
    >
      {links.slice(0, mobile ? 6 : 4).map(([url, label]) => (
        <Link
          href={url}
          key={url}
          aria-current={path === url ? "page" : undefined}
        >
          {mobile && label === "Scholarships" ? "Funding" : label}
        </Link>
      ))}
    </nav>
  );
}
export function Workspace({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    student = path.startsWith("/app/"),
    staff = path.startsWith("/staff/");
  const [theme, setTheme] = useState("system"),
    [saved, setSaved] = useState<string[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [done, setDone] = useState<string[]>([]),
    [targets, setTargets] = useState<Record<string, string>>({});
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
        Fictional Fall 2027 records only. No accounts, submissions or storage.
        Refresh clears this preview.
      </p>
    </>
  );
  return (
    <State.Provider
      value={{
        saved,
        selected,
        done,
        targets,
        save: (id) => setSaved((s) => toggle(s, id)),
        select: (id) => setSelected((s) => toggle(s, id, 2)),
        check: (id) => setDone((s) => toggle(s, id)),
        setTarget: (id, value) => setTargets((s) => ({ ...s, [id]: value })),
      }}
    >
      <a className="skip" href="#public-content">
        Skip to content
      </a>
      <div className="preview">
        <strong>STUDIO / 04.4</strong> Fictional preview · local only{" "}
        <Link href="/">Discover</Link>
        <Link href="/sign-in">Account</Link>
        <Link href="/staff/content">Staff preview</Link>
      </div>
      {student ? (
        <div className="app-shell">
          <aside className="rail">
            <Brand />
            <div className="label">Workspace</div>
            <Link href="/app/colleges">My plan ({saved.length})</Link>
            <Navigation />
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
                <Navigation />
              )}
              <div className="top-actions">
                {appearance}
                {!staff && (
                  <Link className="button dark" href="/app/colleges">
                    Student desk ↗
                  </Link>
                )}
              </div>
            </div>
          </header>
          <div className="wrap content">{content}</div>
        </>
      )}
      {!staff && <Navigation mobile />}
    </State.Provider>
  );
}
