"use client";
import { useEffect, useState, useId } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { NotebookPen, X } from "lucide-react";
type Parent = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
};
export default function StudentBioButton({ studentId }: { studentId: string }) {
  const [open, setOpen] = useState(false),
    [loading, setLoading] = useState(false),
    [saving, setSaving] = useState(false),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  const [notes, setNotes] = useState(""),
    [university, setUniversity] = useState(""),
    [meeting, setMeeting] = useState("");
  const [parentIds, setParentIds] = useState<string[]>([]),
    [parents, setParents] = useState<Parent[]>([]),
    [universities, setUniversities] = useState<string[]>([]);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setLoaded(false);
    setError("");
    fetch(`/api/admin/students/${studentId}/bio`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || "Could not load bio");
        return d;
      })
      .then((d) => {
        setNotes(d.bio?.notes || "");
        setUniversity(d.bio?.university || "");
        setMeeting(d.bio?.lastParentMeeting || "");
        setParentIds(d.parentIds);
        setParents(d.parents);
        setUniversities(d.universities);
        setLoaded(true);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, studentId]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/students/${studentId}/bio`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes,
          university,
          parentIds,
          lastParentMeeting: meeting || null,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Could not save bio");
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const input =
    "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200";
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!saving) setOpen(v);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700"
        >
          <NotebookPen size={15} />
          Bio
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="student-modal-overlay" />
        <Dialog.Content className="student-modal-panel fixed left-1/2 top-1/2 z-[80] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2">
          <header className="student-modal-header bg-indigo-50">
            <div>
              <Dialog.Title>Student bio</Dialog.Title>
              <Dialog.Description className="text-sm text-slate-500">
                Notes, parent accounts and university plans
              </Dialog.Description>
            </div>
            <Dialog.Close
              disabled={saving}
              aria-label="Close bio"
              className="student-modal-close"
            >
              <X size={20} />
            </Dialog.Close>
          </header>
          <form onSubmit={save} className="overflow-y-auto p-6 space-y-5">
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}
            {loading ? (
              <p role="status">Loading bio...</p>
            ) : (
              <>
                <fieldset>
                  <legend className="text-sm font-medium">
                    Parent accounts
                  </legend>
                  <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200 p-3 space-y-2">
                    {parents.length ? (
                      parents.map((p) => (
                        <label
                          key={p.id}
                          className="flex items-start gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={parentIds.includes(p.id)}
                            onChange={(e) =>
                              setParentIds((ids) =>
                                e.target.checked
                                  ? [...ids, p.id]
                                  : ids.filter((id) => id !== p.id),
                              )
                            }
                            className="mt-1"
                          />
                          <span>
                            {p.firstName} {p.lastName}
                            <span className="block text-xs text-slate-500">
                              {p.email}
                            </span>
                          </span>
                        </label>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">
                        No parent accounts yet.
                      </p>
                    )}
                  </div>
                </fieldset>
                <label className="block text-sm font-medium">
                  Preferred university
                  <input
                    list={listId}
                    value={university}
                    maxLength={300}
                    onChange={(e) => setUniversity(e.target.value)}
                    className={input}
                    placeholder="Select or enter a university"
                  />
                  <datalist id={listId}>
                    {universities.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </label>
                <label className="block text-sm font-medium">
                  Last parent meeting
                  <input
                    type="date"
                    value={meeting}
                    onChange={(e) => setMeeting(e.target.value)}
                    className={input}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Notes
                  <textarea
                    value={notes}
                    maxLength={20000}
                    rows={7}
                    onChange={(e) => setNotes(e.target.value)}
                    className={input}
                    placeholder="Student goals, conversations and other notes"
                  />
                </label>
              </>
            )}
            <footer className="student-modal-footer">
              <button
                type="button"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                disabled={!loaded || loading || saving}
                className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save bio"}
              </button>
            </footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
