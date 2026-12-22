"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { GitCommitHorizontal } from "lucide-react";
import { useState } from "react";
import { api, post } from "@/lib/client-api";
import { Ant } from "./logo";
import { Button, VerdictTag } from "./ui";

type Job = { id: string; repository: string; commit: string; status: string; error: string | null; matched: number; total: number };

export function SourceImport({ chainId, address, initial }: { chainId: number; address: string; initial: unknown }) {
  const [jobId, setJobId] = useState((initial as Job[])[0]?.id);
  const submit = useMutation({ mutationFn: (form: FormData) => post<{ id: string }>("/api/v1/imports", { chainId, address, repository: form.get("repository"), commit: form.get("commit") }), onSuccess: ({ id }) => setJobId(id) });
  const { data } = useQuery({ queryKey: ["import", jobId], enabled: !!jobId, queryFn: () => api<{ import: Job | null }>(`/api/v1/imports?id=${jobId}`), initialData: () => (initial as Job[])[0] && { import: (initial as Job[])[0]! }, refetchInterval: (q) => (["QUEUED", "RUNNING"].includes(q.state.data?.import?.status ?? "") ? 1500 : false) });
  const job = data?.import;
  const running = submit.isPending || ["QUEUED", "RUNNING"].includes(job?.status ?? "");
  return (
    <div className="panel grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_1.3fr]">
      <div><h2 className="text-[clamp(32px,2.4vw,48px)] capitalize">Tie it to a commit</h2><p className="mt-2 max-w-[48ch] text-ink-2">Point at a public GitHub commit. Every published source file is hashed the way Git does it and compared with the tree of that commit.</p></div>
      <div>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); submit.mutate(new FormData(e.currentTarget)); }}>
          <label className="text-sm text-ink-2">Repository<input name="repository" required placeholder="owner/name" className="field mt-1" /></label>
          <label className="text-sm text-ink-2">Commit<input name="commit" required placeholder="40-character commit hash" className="field mt-1 font-mono text-[13px]" spellCheck={false} /></label>
          <Button type="submit" disabled={running} className="justify-self-start">{running ? <Ant spin /> : <GitCommitHorizontal size={17} strokeWidth={1.75} />}{running ? "Comparing files" : "Compare source"}</Button>
        </form>
        <div aria-live="polite" className="mt-4">
          {submit.error && <p className="text-sm text-fail-ink">{submit.error.message}</p>}
          {job?.status === "FAILED" && <p className="text-sm text-fail-ink">{job.error}</p>}
          {job?.status === "DONE" && <div className="rounded-xl border border-line p-4"><VerdictTag verdict={job.matched === job.total ? "PASS" : "FAIL"} /><p className="mt-2">{job.matched ? `${job.matched} of ${job.total}` : `None of the ${job.total}`} project files match this commit</p><a className="mt-1 inline-block font-mono text-[13px] text-accent-ink hover:underline" href={`https://github.com/${job.repository}/tree/${job.commit}`} target="_blank" rel="noreferrer">{job.repository}@{job.commit.slice(0, 10)}</a></div>}
        </div>
      </div>
    </div>
  );
}
