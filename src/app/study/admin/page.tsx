import { adminSummary, checkAdmin } from "@/server/study";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

/** Researcher view: /study/admin?key=STUDY_ADMIN_KEY */
export default async function StudyAdmin({ searchParams }: { searchParams: Promise<{ key?: string; purged?: string; msg?: string }> }) {
  const { key, purged, msg } = await searchParams;
  try {
    checkAdmin(key ?? null);
  } catch (e) {
    return <main className="p-6 font-sans">{e instanceof Error ? e.message : "Not allowed."}</main>;
  }
  const s = adminSummary();
  const k = encodeURIComponent(key!);
  const done = Object.values(s.groups).reduce((a, g) => a + g.completed, 0);
  return (
    <main className="mx-auto max-w-[900px] p-6 font-sans text-[14px]">
      <h1 className="t-title">Wusool study · researcher view</h1>
      <p className="mt-2">
        {done} completed · {s.participants.filter((p) => !p.withdrawn).length} started{s.medianMinutes !== null ? ` · median time ${s.medianMinutes} min` : ""}. Assignment keeps the two task versions level.
      </p>
      <table className="mt-4 border-collapse">
        <thead>
          <tr>
            {["Group", "Order", "Started", "Completed"].map((h) => (
              <th key={h} className="border px-3 py-1 text-left">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(s.groups).map(([g, v]) => (
            <tr key={g}>
              <td className="border px-3 py-1">{g}</td>
              <td className="border px-3 py-1">{{ G1: "Task A (Snack Shack)", G2: "Task B (Bun and Co)" }[g] ?? g}</td>
              <td className="border px-3 py-1">{v.started}</td>
              <td className="border px-3 py-1">{v.completed}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 space-x-4">
        <a className="text-blue underline" href={`/api/study/export?key=${k}&what=conditions`}>Download scored results (one row per person × part)</a>
        <a className="text-blue underline" href={`/api/study/export?key=${k}&what=participants`}>Background & final answers</a>
        <a className="text-blue underline" href={`/api/study/export?key=${k}&what=events`}>Event log</a>
      </p>
      <form method="post" action={`/api/study/purge?key=${k}`} className="mt-4">
        <button type="submit" className="rounded-full bg-ink px-4 py-2 text-white">
          Clean up withdrawn participants’ test outings
        </button>
        <span className="ml-3 text-ink-2">Deletes their Wusool accounts, outings and uploads. Their study answers were already deleted when they withdrew.</span>
        {purged !== undefined && <p className="mt-2 text-blue">Done: {purged} outing(s) removed.</p>}
      </form>
      <form method="post" action={`/api/study/withdraw?key=${k}`} className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor="wd-code">Withdraw a participant by code:</label>
        <input id="wd-code" name="code" placeholder="P002" required pattern="[Pp][0-9]{3,}" className="h-9 w-28 rounded-lg border px-2 outline-none transition-shadow focus:border-blue focus:shadow-[0_0_0_4px_rgba(31,59,255,0.12)]" />
        <button type="submit" className="rounded-full border border-ink px-4 py-1.5">Withdraw &amp; delete</button>
        <span className="text-ink-2">Deletes their answers, logs, contact and test outing.</span>
      </form>
      {msg && <p className="mt-2 text-blue">{msg}</p>}
      <h2 className="t-h3 mt-6">Participants</h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr>
            {["Code", "Group", "Started", "Last seen", "Progress", "Status"].map((h) => (
              <th key={h} className="border px-2 py-1 text-left">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.participants.map((p) => (
            <tr key={p.code}>
              <td className="border px-2 py-1">{p.code}</td>
              <td className="border px-2 py-1">{p.group}</td>
              <td className="border px-2 py-1">{p.started.slice(0, 16).replace("T", " ")}</td>
              <td className="border px-2 py-1">{p.lastSeen.slice(0, 16).replace("T", " ")}</td>
              <td className="border px-2 py-1">{p.stages}</td>
              <td className="border px-2 py-1">{p.withdrawn ? "withdrawn" : p.finished ? "done" : "in progress"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.contacts.length > 0 && (
        <>
          <h2 className="t-h3 mt-6">Follow-up volunteers</h2>
          <ul className="mt-2">
            {s.contacts.map((c) => (
              <li key={c.code}>
                {c.code}: {c.contact}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
