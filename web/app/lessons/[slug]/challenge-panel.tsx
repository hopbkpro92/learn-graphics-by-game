"use client";

import type { StarterFile } from "@lgbg/content";
import { useEffect, useRef, useState } from "react";

// What the Run service returns; see run-service/src/grade.ts.
type RunResult = {
  status: "passed" | "failed" | "shader_error" | "compile_error" | "timeout" | "out_of_memory" | "system_error";
  image: string | null;
  steps: { name: string; log: string }[];
  validationErrors: { id: string | null; message: string }[];
  diagnostics: { file: string; line: number; column: number; message: string }[];
  criteria: { id: string; passed: boolean }[];
};

const STATUS_TEXT: Record<RunResult["status"], string> = {
  passed: "Đạt",
  failed: "Chưa đạt",
  shader_error: "Chưa đạt: lỗi shader",
  compile_error: "Chưa đạt: lỗi biên dịch",
  timeout: "Chưa đạt: chạy quá thời gian",
  out_of_memory: "Chưa đạt: dùng quá bộ nhớ",
  system_error: "Hệ thống gặp lỗi",
};

const EXPLANATION: Partial<Record<RunResult["status"], string>> = {
  timeout:
    "Run bị dừng vì chạy quá lâu. Nguyên nhân thường gặp: vòng lặp không kết thúc trong C++ hoặc shader, hoặc chờ một fence không bao giờ được signal.",
  out_of_memory:
    "Run bị dừng vì dùng quá 1 GB bộ nhớ. Hãy xem lại kích thước buffer và image, và những chỗ cấp phát bộ nhớ trong vòng lặp.",
  system_error: "Lỗi này không phải do code của bạn. Hãy thử Run lại.",
};

const CRITERION_TEXT: Record<string, string> = {
  image: "Ảnh khớp ảnh mẫu",
  validation: "Không có lỗi validation",
  exit: "Chương trình kết thúc bình thường",
};

const LOG_TITLE: Record<string, string> = {
  shader: "Log biên dịch shader",
  compile: "Log biên dịch C++",
  run: "Log chương trình in ra",
};

const SYSTEM_ERROR: RunResult = {
  status: "system_error", image: null, steps: [], validationErrors: [], diagnostics: [], criteria: [],
};

const lineId = (file: string, line: number) => `line-${file}-${line}`;

const lineCount = (text: string) => text.split("\n").length;

type ChallengePanelProps = {
  challengeId: string;
  files: StarterFile[];
  sampleImage: SampleImage | null;
  /** By check id. */
  checkTitles: Record<string, string>;
};
type SampleImage = { src: string; width: number; height: number };

export function ChallengePanel({ challengeId, files, sampleImage, checkTitles }: ChallengePanelProps) {
  const [regions, setRegions] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      files.flatMap((file) => file.segments.flatMap((s) => (s.kind === "region" ? [[s.id, s.text]] : []))),
    ),
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  // After an edit the reported lines may hold other code.
  const [edited, setEdited] = useState(false);

  async function run() {
    setRunning(true);
    setResult(null);
    setEdited(false);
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
            errorLines={
              edited || !result ? [] : result.diagnostics.filter((d) => d.file === file.name).map((d) => d.line)
            }
            onChange={(id, code) => {
              setEdited(true);
              setRegions((current) => ({ ...current, [id]: code }));
            }}
          />
        ))}
      </div>
      <div className="output">
        <button type="button" onClick={run} disabled={running}>
          {running ? "Đang Run…" : "Run"}
        </button>
        <div aria-live="polite">{result && <Verdict result={result} checkTitles={checkTitles} />}</div>
        {sampleImage && <Images actual={result?.image ?? null} sample={sampleImage} />}
        {result && <Details result={result} />}
      </div>
    </section>
  );
}

type SourceFileProps = {
  file: StarterFile;
  regions: Record<string, string>;
  errorLines: number[];
  onChange: (id: string, code: string) => void;
};

function SourceFile({ file, regions, errorLines, onChange }: SourceFileProps) {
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
                {Array.from({ length: lines }, (_, i) => firstLine + i).map((line) => (
                  <span key={line} id={lineId(file.name, line)} className={`line-number${errorLines.includes(line) ? " error" : ""}`}>
                    {line}
                  </span>
                ))}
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

function Verdict({ result, checkTitles }: { result: RunResult; checkTitles: Record<string, string> }) {
  const textOf = (id: string) => CRITERION_TEXT[id] ?? checkTitles[id.replace(/^check:/, "")] ?? id;
  const notValidated =
    result.validationErrors.length === 0 && result.criteria.some(({ id, passed }) => id === "validation" && !passed);
  return (
    <>
      <p role="status" className={`verdict ${result.status === "passed" ? "passed" : "not-passed"}`}>
        {STATUS_TEXT[result.status]}
      </p>
      {EXPLANATION[result.status] && <p>{EXPLANATION[result.status]}</p>}
      {result.criteria.length > 0 && (
        <ul className="criteria">
          {result.criteria.map(({ id, passed }) => (
            <li key={id} className={passed ? "passed" : "not-passed"}>
              <strong>{passed ? "Đạt" : "Chưa đạt"}:</strong> {textOf(id)}
            </li>
          ))}
        </ul>
      )}
      {notValidated && <p>Chưa kiểm tra được validation vì không có lệnh Vulkan nào chạy trọn vẹn.</p>}
    </>
  );
}

function Images({ actual, sample }: { actual: string | null; sample: SampleImage }) {
  const size = { width: sample.width, height: sample.height };
  return (
    <div className="images">
      {actual && (
        <figure>
          <img src={`data:image/png;base64,${actual}`} alt="Ảnh kết quả của Run" {...size} />
          <figcaption aria-hidden="true">Kết quả</figcaption>
        </figure>
      )}
      <figure>
        <img src={sample.src} alt="Ảnh mẫu" {...size} />
        <figcaption aria-hidden="true">Ảnh mẫu</figcaption>
      </figure>
    </div>
  );
}

function Details({ result }: { result: RunResult }) {
  const logs = result.steps.filter((step) => step.log.trim());
  return (
    <div className="details">
      {result.diagnostics.length > 0 && (
        <>
          <h3>Lỗi trong code</h3>
          <ul className="diagnostics">
            {result.diagnostics.map(({ file, line, message }, index) => (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => document.getElementById(lineId(file, line))?.scrollIntoView({ block: "center" })}
                >
                  {file}, dòng {line}
                </button>
                <code>{message}</code>
              </li>
            ))}
          </ul>
        </>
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
          <h3>{LOG_TITLE[step.name] ?? step.name}</h3>
          <pre>{step.log}</pre>
        </div>
      ))}
    </div>
  );
}
