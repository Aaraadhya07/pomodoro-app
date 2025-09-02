import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

// Single-file Pomodoro App (React) — Light theme only
// Features: configurable durations, timer, cycles, localStorage persistence,
// session analytics (bar chart for last 7 days + pie for mode distribution),
// nice animations (Framer Motion), SVG circular progress, responsive layout.

export default function PomodoroApp() {
  // Palette (user-specified) as CSS variables
  const PALETTE = {
    accent: "#F89A00", // vivid orange (primary)
    sand: "#B7A694", // muted taupe
    coral: "#ED8451", // coral/peach
    olive: "#908635", // olive
    lime: "#B0B039", // chartreuse
  };

  // Defaults (minutes)
  const DEFAULTS = {
    work: 25,
    shortBreak: 5,
    longBreak: 15,
    cyclesBeforeLong: 4,
  };

  // --- Local Storage Helpers ---
  const load = (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // ignore
    }
  };

  // --- State ---
  const [settings, setSettings] = useState(() =>
    load("pomodoro_settings", DEFAULTS)
  );
  const [mode, setMode] = useState("work"); // work | shortBreak | longBreak
  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(settings.work * 60);
  const [cycleCount, setCycleCount] = useState(0);
  const [sessions, setSessions] = useState(() => load("pomodoro_sessions", []));

  const timerRef = useRef(null);
  const startTimeRef = useRef(null);

  // Keep secondsLeft in sync when settings change
  useEffect(() => {
    const newSecs = settings[mode] * 60;
    setSecondsLeft(newSecs);
  }, [settings, mode]);

  // Persist settings + sessions
  useEffect(() => save("pomodoro_settings", settings), [settings]);
  useEffect(() => save("pomodoro_sessions", sessions), [sessions]);

  // Timer effect
  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    startTimeRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          handleComplete();
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  // --- Handlers ---
  const handleStartPause = () => {
    setIsRunning((r) => !r);
  };

  const handleReset = () => {
    setIsRunning(false);
    setSecondsLeft(settings[mode] * 60);
  };

  const switchMode = (m) => {
    setIsRunning(false);
    setMode(m);
    setSecondsLeft(settings[m] * 60);
  };

  const handleComplete = () => {
    // Record session only if it was work (count as studied time)
    const endedAt = Date.now();
    const durationMinutes = Math.round((settings[mode] * 60) / 60);

    const session = {
      id: Math.random().toString(36).slice(2, 9),
      mode,
      lengthMinutes: Math.round((startTimeRef.current ? (endedAt - startTimeRef.current) / 60000 : settings[mode])),
      timestamp: endedAt,
    };

    setSessions((s) => [session, ...s].slice(0, 1000));

    // cycle logic
    if (mode === "work") {
      setCycleCount((c) => {
        const next = c + 1;
        if (next % settings.cyclesBeforeLong === 0) {
          setMode("longBreak");
          setSecondsLeft(settings.longBreak * 60);
        } else {
          setMode("shortBreak");
          setSecondsLeft(settings.shortBreak * 60);
        }
        return next;
      });
    } else {
      // from break go to work
      setMode("work");
      setSecondsLeft(settings.work * 60);
    }

    // brief celebratory animation via small paused start
    setIsRunning(false);
    // Auto-start next round after tiny delay to keep UX optional
    setTimeout(() => setIsRunning(true), 800);
  };

  const handleSkip = () => {
    setIsRunning(false);
    // skip to next relevant mode
    if (mode === "work") {
      setMode("shortBreak");
      setSecondsLeft(settings.shortBreak * 60);
    } else {
      setMode("work");
      setSecondsLeft(settings.work * 60);
    }
  };

  const updateSetting = (k, v) => {
    setSettings((s) => ({ ...s, [k]: Number(v) }));
    // immediate reflect if same mode
    if (k === mode) setSecondsLeft(Number(v) * 60);
  };

  // --- Analytics helpers ---
  const lastNDays = (n = 7) => {
    const days = [];
    const today = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      days.push(d);
    }
    return days;
  };

  const analyticsBarData = (() => {
    const days = lastNDays(7);
    const map = days.map((d) => ({
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      dateKey: d.toISOString().slice(0, 10),
      minutes: 0,
    }));

    sessions.forEach((sess) => {
      const key = new Date(sess.timestamp).toISOString().slice(0, 10);
      const found = map.find((m) => m.dateKey === key);
      if (found && sess.mode === "work") found.minutes += sess.lengthMinutes || 1;
    });

    return map;
  })();

  const analyticsPieData = (() => {
    const acc = { work: 0, shortBreak: 0, longBreak: 0 };
    sessions.forEach((s) => {
      acc[s.mode] = (acc[s.mode] || 0) + (s.lengthMinutes || 0);
    });
    return [
      { name: "Work", value: acc.work },
      { name: "Short Break", value: acc.shortBreak },
      { name: "Long Break", value: acc.longBreak },
    ];
  })();

  // Formatters
  const mmss = (s) => {
    const m = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  };

  // Circular progress
  const totalForMode = settings[mode] * 60;
  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / totalForMode));

  // quick totals
  const totalStudied = sessions.filter((s) => s.mode === "work").reduce((a, b) => a + (b.lengthMinutes || 0), 0);

  // some small helper components inside the file for clarity
  const ModeButton = ({ id, label }) => (
    <button
      onClick={() => switchMode(id)}
      className={`px-3 py-1 rounded-lg font-semibold text-sm shadow-sm transition-transform transform hover:-translate-y-0.5 focus:outline-none ${mode === id ? "ring-2 ring-offset-2" : "opacity-80"}`}
      style={{
        border: "1px solid rgba(0,0,0,0.06)",
        background: mode === id ? PALETTE.accent : "transparent",
        color: mode === id ? "white" : "#2b2b2b",
      }}
    >
      {label}
    </button>
  );

  return (
    <div
      className="min-h-screen p-6 font-sans bg-white text-gray-900"
      style={{
        // make a subtle page background gradient using palette
        background: `linear-gradient(180deg, rgba(248,154,0,0.03) 0%, rgba(176,176,57,0.02) 40%, #ffffff 100%)`,
      }}
    >
      {/* Theme CSS variables (for quick tweaking) */}
      <style>{`
        :root{
          --accent: ${PALETTE.accent};
          --sand: ${PALETTE.sand};
          --coral: ${PALETTE.coral};
          --olive: ${PALETTE.olive};
          --lime: ${PALETTE.lime};
        }
        /* small scrollbar polish */
        ::-webkit-scrollbar{height:10px;width:8px}
        ::-webkit-scrollbar-thumb{background:var(--sand);border-radius:10px}
      `}</style>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Timer + Controls */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="lg:col-span-1 p-6 rounded-2xl shadow-lg bg-white"
          style={{ border: "1px solid rgba(0,0,0,0.04)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold">🍅 <span className="ml-2">$1</span></h2>
            <div className="text-sm text-gray-500">Total: <strong>{totalStudied}</strong> min</div>
          </div>

          <div className="flex gap-3 mb-5">
            <ModeButton id="work" label="Work" />
            <ModeButton id="shortBreak" label="Short" />
            <ModeButton id="longBreak" label="Long" />
          </div>

          <div className="flex items-center justify-center">
            <div className="relative flex items-center justify-center" style={{ width: 240, height: 240 }}>
              <svg width="240" height="240">
                <defs>
                  <linearGradient id="grad1" x1="0%" x2="100%">
                    <stop offset="0%" stopColor={PALETTE.accent} stopOpacity="1" />
                    <stop offset="100%" stopColor={PALETTE.coral} stopOpacity="1" />
                  </linearGradient>
                </defs>
                <circle cx="120" cy="120" r="88" fill="#fff" stroke="#f0f0f0" strokeWidth="12" />
                <circle
                  cx="120"
                  cy="120"
                  r="88"
                  fill="transparent"
                  stroke="url(#grad1)"
                  strokeWidth="12"
                  strokeDasharray={`${2 * Math.PI * 88}`}
                  strokeDashoffset={`${(1 - progress) * 2 * Math.PI * 88}`}
                  strokeLinecap="round"
                  transform="rotate(-90 120 120)"
                />
              </svg>

              <div className="absolute flex flex-col items-center justify-center">
                <div className="text-xs text-gray-500 uppercase tracking-wider">{mode === "work" ? "Work" : mode === "shortBreak" ? "Short" : "Long"}</div>
                <div className="text-4xl font-extrabold mt-2">{mmss(secondsLeft)}</div>
                <div className="text-sm text-gray-500 mt-1">{Math.round(progress * 100)}%</div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3 justify-center">
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={handleStartPause}
              className="px-5 py-2 rounded-xl font-semibold shadow-md"
              style={{ background: PALETTE.accent, color: "white" }}
            >
              {isRunning ? "Pause" : "Start"}
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={handleReset}
              className="px-4 py-2 rounded-xl font-semibold border"
              style={{ borderColor: "rgba(0,0,0,0.06)" }}
            >
              Reset
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={handleSkip}
              className="px-4 py-2 rounded-xl font-semibold"
              style={{ background: PALETTE.sand, color: "#1f2937" }}
            >
              Skip
            </motion.button>
          </div>

          <div className="mt-6 text-sm text-gray-700">
            <div className="mb-2 font-semibold">$1</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs">Work (min)</label>
              <input type="number" min={1} value={settings.work} onChange={(e) => updateSetting("work", e.target.value)} className="p-2 rounded border" />
              <label className="text-xs">Short Break (min)</label>
              <input type="number" min={1} value={settings.shortBreak} onChange={(e) => updateSetting("shortBreak", e.target.value)} className="p-2 rounded border" />
              <label className="text-xs">Long Break (min)</label>
              <input type="number" min={1} value={settings.longBreak} onChange={(e) => updateSetting("longBreak", e.target.value)} className="p-2 rounded border" />
              <label className="text-xs">Cycles before Long</label>
              <input type="number" min={1} value={settings.cyclesBeforeLong} onChange={(e) => updateSetting("cyclesBeforeLong", e.target.value)} className="p-2 rounded border" />
            </div>
          </div>

          <div className="mt-6 text-sm text-gray-600">
            <div className="font-semibold">Quick Actions</div>
            <div className="flex gap-2 mt-2">
              <button onClick={() => { setSessions([]); }} className="text-xs px-3 py-1 rounded bg-gray-100">Clear Sessions</button>
              <button onClick={() => navigator.clipboard?.writeText(JSON.stringify(sessions))} className="text-xs px-3 py-1 rounded bg-gray-100">Export JSON</button>
            </div>
          </div>
        </motion.div>

        {/* Middle: Analytics */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.06 }}
          className="lg:col-span-2 p-6 rounded-2xl shadow-lg bg-white flex flex-col gap-6"
          style={{ border: "1px solid rgba(0,0,0,0.04)" }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">$1</h3>
            <div className="text-sm text-gray-500">Showing last <strong>7</strong> days</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl shadow-sm bg-white" style={{ border: "1px solid rgba(0,0,0,0.04)" }}>
              <div className="text-sm text-gray-500">Studied (minutes)</div>
              <div className="text-2xl font-extrabold mt-2">{totalStudied} <span className="text-sm font-medium">min</span></div>
              <div className="text-xs text-gray-400 mt-1">All recorded work sessions</div>
            </div>

            <div className="p-4 rounded-xl shadow-sm bg-white flex flex-col items-center justify-center" style={{ border: "1px solid rgba(0,0,0,0.04)" }}>
              <div className="text-sm text-gray-500">Cycle Count</div>
              <div className="text-2xl font-extrabold mt-2">{cycleCount}</div>
              <div className="text-xs text-gray-400 mt-1">Completed work rounds</div>
            </div>

            <div className="p-4 rounded-xl shadow-sm bg-white" style={{ border: "1px solid rgba(0,0,0,0.04)" }}>
              <div className="text-sm text-gray-500">Recent Session</div>
              <div className="text-base font-semibold mt-2">{sessions[0] ? `${sessions[0].mode} • ${sessions[0].lengthMinutes} min` : "—"}</div>
              <div className="text-xs text-gray-400 mt-1">Most recent recorded session</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-white" style={{ border: "1px solid rgba(0,0,0,0.04)" }}>
              <div className="mb-2 font-semibold text-sm">$1</div>
              <div style={{ width: "100%", height: 220 }}>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={analyticsBarData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="minutes" radius={[6,6,0,0]}>
                      {analyticsBarData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={idx === analyticsBarData.length - 1 ? PALETTE.accent : PALETTE.sand} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white flex flex-col items-center justify-center" style={{ border: "1px solid rgba(0,0,0,0.04)" }}>
              <div className="w-full mb-2 font-semibold text-sm">$1</div>
              <div style={{ width: "100%", height: 220 }}>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={analyticsPieData} dataKey="value" nameKey="name" innerRadius={36} outerRadius={80} paddingAngle={6}>
                      <Cell key="cell-1" fill={PALETTE.accent} />
                      <Cell key="cell-2" fill={PALETTE.coral} />
                      <Cell key="cell-3" fill={PALETTE.sand} />
                    </Pie>
                    <Legend />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="font-semibold mb-2">$1</div>
            <div className="max-h-48 overflow-auto p-2 rounded bg-gray-50">
              {sessions.length === 0 ? (
                <div className="text-sm text-gray-400 p-4">No sessions recorded yet — start a round!</div>
              ) : (
                sessions.slice(0, 20).map((s) => (
                  <div key={s.id} className="flex items-center justify-between p-2 border-b last:border-b-0">
                    <div>
                      <div className="text-sm font-medium">{s.mode}</div>
                      <div className="text-xs text-gray-400">{new Date(s.timestamp).toLocaleString()}</div>
                    </div>
                    <div className="text-sm font-semibold">{s.lengthMinutes} min</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

