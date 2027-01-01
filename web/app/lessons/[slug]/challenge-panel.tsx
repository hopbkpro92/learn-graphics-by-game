"use client";

import type { StarterFile } from "@lgbg/content";
import { useEffect, useRef, useState } from "react";

// What the Run service returns; see run-service/src/grade.ts.
type RunResult = {
  status: "passed" | "failed" | "shader_error" | "compile_error" | "timeout" | "out_of_memory" | "system_error";
  image: string | null;
  steps: { name: string; log: string }[];
  validationErrors: { id: string | null; message: string }[];
  criteria: { id: "image" | "validation"; passed: boolean }[];
};

const STATUS_TEXT: Record<RunResult["status"], string> = {
  passed: "Đạt",
  failed: "Chưa đạt",
  shader_error: "Chưa đạt: lỗi shader",
  compile_error: "Chưa đạt: lỗi biên dịch",
  timeout: "Chưa đạt: chạy quá thời gian",
  out_of_memory: "Chưa đạt: dùng quá bộ nhớ",
  system_error: "Hệ thống gặp lỗi, không phải do code của bạn. Hãy thử Run lại.",
};

const CRITERION_TEXT = {
  image: { passed: "Ảnh khớp ảnh mẫu", failed: "Ảnh chưa khớp ảnh mẫu" },
  validation: { passed: "Không có lỗi validation", failed: "Có lỗi validation" },
};

const SYSTEM_ERROR: RunResult = { status: "system_error", image: null, steps: [], validationErrors: [], criteria: [] };

const lineCount = (text: string) => text.split("\n").length;

export function ChallengePanel({ challengeId, files }: { challengeId: string; files: StarterFile[] }) {
  const [regions, setRegions] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      files.flatMap((file) => file.segments.flatMap((s) => (s.kind === "region" ? [[s.id, s.text]] : []))),
    ),
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  async function run() {
    setRunning(true);
    setResult(null);
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ challengeId, regions }),
      });
      setResult(response.ok ? await response.json() : SYSTEM_ERROR);
    } catch {
      setResult(SYSTEM_ERROR);
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="challenge" aria-label="Challenge">
      <div className="code">
        {files.map((file) => (
          <SourceFile
            key={file.name}
            file={file}
            regions={regions}
            onChange={(id, code) => setRegions((current) => ({ ...current, [id]: code }))}
          />
        ))}
      </div>
      <div className="output">
        <button type="button" onClick={run} disabled={running}>
          {running ? "Đang Run…" : "Run"}
        </button>
        <div aria-live="polite">{result && <Result result={result} />}</div>
      </div>
    </section>
  );
}

type SourceFileProps = {
  file: StarterFile;
  regions: Record<string, string>;
  onChange: (id: string, code: string) => void;
};

function SourceFile({ file, regions, onChange }: SourceFileProps) {
  const body = useRef<HTMLDivElement>(null);
  // The region can be far down the file, so start with it in view.
  useEffect(() => {
    const region = body.current?.querySelector<HTMLElement>(".region");
    if (body.current && region) body.current.scrollTop = region.offsetTop - body.current.clientHeight / 3;
  }, []);

  let nextLine = 1;
  return (
    <div className="file">
      <h3>{file.name}</h3>
      <div className="file-body" ref={body}>
        {file.segments.map((segment, index) => {
          const text = segment.kind === "fixed" ? segment.text : regions[segment.id];
          const lines = lineCount(text);
          const firstLine = nextLine;
          nextLine += lines;
          return (
            <div key={index} className={`segment ${segment.kind}`}>
              <pre className="line-numbers" aria-hidden="true">
                {Array.from({ length: lines }, (_, i) => firstLine + i).join("\n")}
              </pre>
              {segment.kind === "fixed" ? (
                <pre>{text}</pre>
              ) : (
                <textarea
                  aria-label={`Vùng được sửa: ${segment.id}`}
                  value={text}
                  rows={lines}
                  wrap="off"
                  spellCheck={false}
                  onChange={(event) => onChange(segment.id, event.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Result({ result }: { result: RunResult }) {
  const logs = result.steps.filter((step) => step.log.trim());
  return (
    <div className="result">
      <p role="status" className={`verdict ${result.status === "passed" ? "passed" : "not-passed"}`}>
        {STATUS_TEXT[result.status]}
      </p>
      {result.criteria.length > 0 && (
        <ul>
          {result.criteria.map(({ id, passed }) => (
            <li key={id}>{CRITERION_TEXT[id][passed ? "passed" : "failed"]}</li>
          ))}
        </ul>
      )}
      {result.image && (
        <img src={`data:image/png;base64,${result.image}`} alt="Ảnh kết quả của Run" />
      )}
      {result.validationErrors.length > 0 && (
        <>
          <h3>Lỗi validation</h3>
          {result.validationErrors.map((error, index) => (
            <pre key={index}>{error.message}</pre>
          ))}
        </>
      )}
      {logs.map((step) => (
        <div key={step.name}>
          <h3>Log: {step.name}</h3>
          <pre>{step.log}</pre>
        </div>
      ))}
    </div>
  );
}
