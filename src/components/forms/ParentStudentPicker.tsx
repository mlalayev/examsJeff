"use client";
import { useEffect, useState } from "react";
export default function ParentStudentPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState(""),
    [options, setOptions] = useState<{ id: string; label: string }[]>([]),
    [known, setKnown] = useState<Record<string, string>>({}),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          `/api/admin/parent-students?search=${encodeURIComponent(search)}`,
          { signal: controller.signal },
        );
        const d = await r.json();
        if (!r.ok) throw Error(d.error || "Unable to load students");
        if (controller.signal.aborted) return;
        setOptions(d.students);
        setKnown((prev) => ({
          ...prev,
          ...Object.fromEntries(
            d.students.map((s: { id: string; label: string }) => [
              s.id,
              s.label,
            ]),
          ),
        }));
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, retry]);
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        Assign students
        <input
          aria-label="Search students to assign"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email"
          className="mt-2 w-full rounded-lg border px-3 py-2"
        />
      </label>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((id) => (
            <button
              type="button"
              key={id}
              onClick={() => onChange(value.filter((v) => v !== id))}
              className="rounded-lg bg-indigo-50 px-3 py-1 text-xs text-indigo-800"
              aria-label={`Remove ${known[id] || "student"}`}
            >
              {known[id] || "Selected student"} ×
            </button>
          ))}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}{" "}
          <button type="button" onClick={() => setRetry((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : loading ? (
        <p role="status" className="text-sm text-slate-500">
          Loading students…
        </p>
      ) : (
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3">
          {options.map((s) => (
            <label key={s.id} className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={value.includes(s.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...new Set([...value, s.id])]
                      : value.filter((id) => id !== s.id),
                  )
                }
              />
              {s.label}
            </label>
          ))}
          {!options.length && (
            <p className="text-sm text-slate-500">No students found.</p>
          )}
        </div>
      )}
      <p className="text-xs text-slate-500">
        {value.length} selected. Saved reports and exam results will appear in
        this parent's account automatically.
      </p>
    </div>
  );
}
