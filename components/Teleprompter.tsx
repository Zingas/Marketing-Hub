"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const SPEEDS = [
  { label: "Slow", perMinute: 100 },
  { label: "Normal", perMinute: 135 },
  { label: "Fast", perMinute: 170 },
];
const SIZES = [
  { label: "Medium", px: 36 },
  { label: "Large", px: 52 },
  { label: "Extra large", px: 72 },
];
const COUNTDOWN = 3;

/** Large scrolling text to read from while filming. Tap the words, or press space, to start and pause. */
export function Teleprompter({ title, lines, backHref }: { title: string; lines: string[]; backHref: string }) {
  const [speed, setSpeed] = useState(1);
  const [size, setSize] = useState(1);
  const [mirror, setMirror] = useState(false);
  const [count, setCount] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [finished, setFinished] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const words = lines.join(" ").split(/\s+/).filter(Boolean).length;

  const play = useCallback(() => {
    const el = screen.current;
    if (!el) return;
    if (rolling || count) {
      setRolling(false);
      setCount(0);
      return;
    }
    // From the top, count in. After a pause, carry straight on.
    if (finished || el.scrollTop < 4) {
      el.scrollTop = 0;
      setFinished(false);
      setCount(COUNTDOWN);
    } else {
      setRolling(true);
    }
  }, [rolling, count, finished]);

  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => {
      if (count === 1) setRolling(true);
      setCount(count - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [count]);

  useEffect(() => {
    const el = screen.current;
    if (!rolling || !el) return;
    // The words pass at reading speed whatever the text size, because the distance comes from the text itself.
    const distance = el.scrollHeight - el.clientHeight;
    const perSecond = distance / Math.max(4, (words / SPEEDS[speed].perMinute) * 60);
    let at = el.scrollTop;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      at += (Math.min(now - last, 100) / 1000) * perSecond;
      last = now;
      el.scrollTop = at;
      if (at >= distance - 1) {
        setRolling(false);
        setFinished(true);
        return;
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [rolling, speed, size, words]);

  // Keep the phone awake while the words are moving.
  useEffect(() => {
    if (!rolling && !count) return;
    let lock: { release: () => Promise<void> } | null = null;
    let over = false;
    navigator.wakeLock
      ?.request("screen")
      .then((l) => (over ? void l.release() : (lock = l)))
      .catch(() => {});
    return () => {
      over = true;
      lock?.release().catch(() => {});
    };
  }, [rolling, count]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target as Element).closest("button, a, select, input")) return;
      e.preventDefault();
      play();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [play]);

  const choice = (name: string, options: { label: string }[], value: number, set: (n: number) => void) => (
    <label>
      {name}
      <select value={value} onChange={(e) => set(Number(e.target.value))}>
        {options.map((o, i) => (
          <option key={o.label} value={i}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="prompter">
      <div className="prompter-bar">
        <Link href={backHref}>Done</Link>
        <h1>{title}</h1>
        <button type="button" className="button gold small" onClick={play}>
          {rolling || count ? "Pause" : finished ? "Start over" : "Start"}
        </button>
      </div>
      <div className="prompter-screen" ref={screen} onClick={play} style={{ fontSize: SIZES[size].px, transform: mirror ? "scaleX(-1)" : undefined }}>
        <div className="prompter-text">
          {lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      </div>
      {count > 0 && (
        <p className="prompter-count" role="status">
          {count}
        </p>
      )}
      <div className="prompter-bar prompter-settings">
        {choice("Speed", SPEEDS, speed, setSpeed)}
        {choice("Text", SIZES, size, setSize)}
        <label>
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror
        </label>
        <p>Prop this beside the camera lens. Tap the words to start and pause.</p>
      </div>
    </div>
  );
}
