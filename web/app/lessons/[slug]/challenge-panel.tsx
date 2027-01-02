"use client";

import type { Locale, StarterFile } from "@lgbg/content";
import { useEffect, useRef, useState } from "react";
import { MESSAGES, type Messages } from "../../messages";

// What the Run service returns; see run-service/src/grade.ts.
type RunResult = {
  status: keyof Messages["status"];
  image: string | null;
  steps: { name: string; log: string }[];
  validationErrors: { id: string | null; message: string }[];
  diagnostics: { file: string; line: number; column: number; message: string }[];
  criteria: { id: string; passed: boolean }[];
};

const SYSTEM_ERROR: RunResult = {
  status: "system_error", image: null, steps: [], validationErrors: [], diagnostics: [], criteria: [],
};

const lineId = (file: string, line: number) => `line-${file}-${line}`;

const lineCount = (text: string) => text.split("\n").length;

type ChallengePanelProps = {
  locale: Locale;
  challengeId: string;
  files: StarterFile[];
  sampleImage: SampleImage | null;
  /** By check id. */
  checkTitles: Record<string, string>;
};
type SampleImage = { src: string; width: number; height: number };

export function ChallengePanel({ locale, challengeId, files, sampleImage, checkTitles }: ChallengePanelProps) {
  const t = MESSAGES[locale];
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
            t={t}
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
          {running ? t.running : "Run"}
        </button>
        <div aria-live="polite">{result && <Verdict t={t} result={result} checkTitles={checkTitles} />}</div>
        {sampleImage && <Images t={t} actual={result?.image ?? null} sample={sampleImage} />}
        {result && <Details t={t} result={result} />}
      </div>
    </section>
  );
}

type SourceFileProps = {
  t: Messages;
  file: StarterFile;
  regions: Record<string, string>;
  errorLines: number[];
  onChange: (id: string, code: string) => void;
};

function SourceFile({ t, file, regions, errorLines, onChange }: SourceFileProps) {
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
                  aria-label={t.editableRegion(segment.id)}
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

function Verdict({ t, result, checkTitles }: { t: Messages; result: RunResult; checkTitles: Record<string, string> }) {
  const textOf = (id: string) => t.criterion[id] ?? checkTitles[id.replace(/^check:/, "")] ?? id;
  const notValidated =
    result.validationErrors.length === 0 && result.criteria.some(({ id, passed }) => id === "validation" && !passed);
  return (
    <>
      <p role="status" className={`verdict ${result.status === "passed" ? "passed" : "not-passed"}`}>
        {t.status[result.status]}
      </p>
      {t.explanation[result.status] && <p>{t.explanation[result.status]}</p>}
      {result.criteria.length > 0 && (
        <ul className="criteria">
          {result.criteria.map(({ id, passed }) => (
            <li key={id} className={passed ? "passed" : "not-passed"}>
              <strong>{passed ? t.passed : t.notPassed}:</strong> {textOf(id)}
            </li>
          ))}
        </ul>
      )}
      {notValidated && <p>{t.notValidated}</p>}
    </>
  );
}

function Images({ t, actual, sample }: { t: Messages; actual: string | null; sample: SampleImage }) {
  const size = { width: sample.width, height: sample.height };
  return (
    <div className="images">
      {actual && (
        <figure>
          <img src={`data:image/png;base64,${actual}`} alt={t.resultImage} {...size} />
          <figcaption aria-hidden="true">{t.result}</figcaption>
        </figure>
      )}
      <figure>
        <img src={sample.src} alt={t.sampleImage} {...size} />
        <figcaption aria-hidden="true">{t.sampleImage}</figcaption>
      </figure>
    </div>
  );
}

function Details({ t, result }: { t: Messages; result: RunResult }) {
  const logs = result.steps.filter((step) => step.log.trim());
  return (
    <div className="details">
      {result.diagnostics.length > 0 && (
        <>
          <h3>{t.codeErrors}</h3>
          <ul className="diagnostics">
            {result.diagnostics.map(({ file, line, message }, index) => (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => document.getElementById(lineId(file, line))?.scrollIntoView({ block: "center" })}
                >
                  {t.place(file, line)}
                </button>
                <code>{message}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {result.validationErrors.length > 0 && (
        <>
          <h3>{t.validationErrors}</h3>
          {result.validationErrors.map((error, index) => (
            <pre key={index}>{error.message}</pre>
          ))}
        </>
      )}
      {logs.map((step) => (
        <div key={step.name}>
          <h3>{t.log[step.name] ?? step.name}</h3>
          <pre>{step.log}</pre>
        </div>
      ))}
    </div>
  );
}
