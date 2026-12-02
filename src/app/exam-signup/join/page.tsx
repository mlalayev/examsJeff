"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { attemptRunnerPath } from "@/lib/attempt-runner-path";
function JoinExam() {
  const router = useRouter(),
    params = useSearchParams();
  const bookingId = params.get("bookingId");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!bookingId) {
      setError("No exam booking was provided.");
      return;
    }
    let cancelled = false;
    setError("");
    fetch("/api/student/attempt/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId }),
    })
      .then(async (r) => {
        const data = await r.json();
        if (cancelled) return;
        if (r.status === 401 || r.status === 403) {
          router.replace(
            `/auth/login?callbackUrl=${encodeURIComponent(`/exam-signup/join?bookingId=${encodeURIComponent(bookingId)}`)}`,
          );
          return;
        }
        if (!r.ok) throw new Error(data.error || "Unable to open your exam");
        router.replace(attemptRunnerPath(data.attemptId, data.examCategory));
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, retry, router]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-lg rounded-2xl border bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-semibold text-[#303380]">
          Your exam is ready
        </h1>
        {error ? (
          <>
            <p role="alert" className="my-4 text-red-700">
              {error}
            </p>
            <p className="mb-4 text-sm text-slate-600">
              Your account and exam booking are saved. You do not need to
              register again.
            </p>
            <button
              onClick={() => setRetry((n) => n + 1)}
              className="rounded-lg bg-[#303380] px-5 py-3 text-white"
            >
              Try again
            </button>
            <Link
              href="/dashboard/student/exams"
              className="ml-4 text-sm underline"
            >
              My exams
            </Link>
          </>
        ) : (
          <p role="status" className="mt-4 text-slate-600">
            Opening your exam… Please complete the device check before starting.
          </p>
        )}
      </section>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Opening exam…</p>}>
      <JoinExam />
    </Suspense>
  );
}
