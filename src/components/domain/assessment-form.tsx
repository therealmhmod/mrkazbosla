"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { fetchWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import { saveAssessmentReport } from "@/server/actions/assessments";

export type AssessmentSessionOption = {
  id: string;
  label: string;
  serviceName: string;
};

type UploadedFile = {
  key: string;
  fileName: string;
  contentType: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
};

export async function uploadFile(file: File): Promise<UploadedFile> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetchWithTimeout("/api/files/upload", { method: "POST", body: form });
  const body = (await res.json().catch(() => null)) as UploadedFile | null;
  if (!res.ok || !body?.key) throw new Error(ar.assessments.uploadFailed);
  return body;
}

export function AssessmentForm({
  sessions,
  defaultTestName,
}: {
  sessions: AssessmentSessionOption[];
  defaultTestName?: string;
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? "");
  const [testName, setTestName] = useState(defaultTestName ?? "");
  const [resultSummary, setResultSummary] = useState("");
  const [reportText, setReportText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      setError(null);
      setSaved(false);
      try {
        const uploaded = file ? await uploadFile(file) : null;
        const result = await saveAssessmentReport({
          sessionId,
          testName,
          resultSummary,
          reportText,
          file: uploaded,
        });
        if (result.ok) {
          setSaved(true);
          router.refresh();
        } else {
          setError(result.error);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : ar.assessments.uploadFailed);
      }
    });
  }

  if (!sessions.length) return null;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-card p-5">
      <h3 className="font-semibold text-ink">{ar.assessments.addReport}</h3>
      <Field label={ar.assessments.sessionLabel} htmlFor="assess-session">
        <Select id="assess-session" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={ar.assessments.testName} htmlFor="assess-test-name" required>
        <Input id="assess-test-name" value={testName} onChange={(e) => setTestName(e.target.value)} />
      </Field>
      <Field label={ar.assessments.resultSummary} htmlFor="assess-summary">
        <Textarea id="assess-summary" rows={3} value={resultSummary} onChange={(e) => setResultSummary(e.target.value)} />
      </Field>
      <Field label={ar.assessments.reportText} htmlFor="assess-report">
        <Textarea id="assess-report" rows={4} value={reportText} onChange={(e) => setReportText(e.target.value)} />
      </Field>
      <Field label={ar.assessments.attachFile} htmlFor="assess-file" hint={ar.assessments.fileHint}>
        <Input
          id="assess-file"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-green-700">
          {ar.assessments.saved}
        </p>
      ) : null}
      <div>
        <Button variant="primary" onClick={submit} disabled={isPending || !sessionId || !testName.trim()}>
          {ar.assessments.saveReport}
        </Button>
      </div>
    </div>
  );
}
