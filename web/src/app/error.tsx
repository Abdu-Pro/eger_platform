"use client";
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <>
      <h1>Could not load this view</h1>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </>
  );
}
