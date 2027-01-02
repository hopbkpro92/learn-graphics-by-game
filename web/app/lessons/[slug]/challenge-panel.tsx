"use client";

import type { Locale, ShaderLanguage, StarterFile } from "@lgbg/content";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Progress } from "../../../server/progress.ts";
import { useLogin } from "../../login";
import { MESSAGES, type Messages } from "../../messages";
import { CodeEditor, isEditable, showLine, type Place } from "./code-editor";
import { Images, type SampleImage } from "./images";
import { ShaderLanguageSwitch } from "./shader-language-switch";
import { useSavedCode } from "./use-saved-code";

// What the Run service returns; see run-service/src/grade.ts.
type RunResult = {
  status: keyof Messages["status"];
  image: string | null;
  frames: { drawn: number; expected: number; wrong: number[] } | null;
  steps: { name: string; log: string }[];
  validationErrors: { id: string | null; message: string }[];
  diagnostics: { file: string; line: number; column: number; message: string }[];
  criteria: { id: string; passed: boolean }[];
};

// What the Run service says while it works; see run-service/src/server.ts.
type RunMessage = { queued: number } | { started: true } | { result: RunResult; progress: Progress | null };

async function* readLines<Line>(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<Line> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    const lines = (rest + chunk.value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) yield JSON.parse(line);
  }
}

/** As in the content package, which cannot be used here because it reads files. */
const regionsOf = (files: StarterFile[]) =>
  Object.fromEntries(files.flatMap((file) => file.segments.flatMap((s) => (s.kind === "region" ? [[s.id, s.text]] : []))));

const SYSTEM_ERROR: RunResult = {
  status: "system_error", image: null, frames: null, steps: [], validationErrors: [], diagnostics: [], criteria: [],
};

type ChallengePanelProps = {
  locale: Locale;
  challengeId: string;
  files: StarterFile[];
  /** What the shaders in `files` are written in, if there are any. */
  shaderLanguage: ShaderLanguage;
  canChooseShaderLanguage: boolean;
  sampleImage: SampleImage | null;
  /** By check id. */
  checkTitles: Record<string, string>;
  passedNote: string | null;
};

export function ChallengePanel({ locale, challengeId, files, shaderLanguage, canChooseShaderLanguage, sampleImage, checkTitles, passedNote }: ChallengePanelProps) {
  const t = MESSAGES[locale];
  const code = useSavedCode(challengeId, regionsOf(files));
  const [chosenFile, setFile] = useState((files.find(isEditable) ?? files[0]).name);
  // After a change of shader language the file may be gone. Then a shader takes its place.
  const file = (files.find(({ name }) => name === chosenFile) ?? files.find(({ name }) => name.startsWith("shader.")) ?? files[0]).name;
  const login = useLogin();
  const router = useRouter();
  /** Set while a Run is waiting or going. */
  const [cancel, setCancel] = useState<(() => void) | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ result: RunResult; shaderLanguage: ShaderLanguage } | null>(null);
  // A result says nothing about code in the other language.
  const result = outcome?.shaderLanguage === shaderLanguage ? outcome.result : null;
  const setResult = (next: RunResult | null) => setOutcome(next && { result: next, shaderLanguage });
  // After an edit the reported lines may hold other code.
  const [edited, setEdited] = useState(false);

  async function run() {
    // The server decides; asking here first only saves a request.
    if (login.name === null && !(await login.ask())) return;
    await start();
  }

  async function start() {
    const abort = new AbortController();
    setCancel(() => () => abort.abort());
    setNotice(null);
    setResult(null);
    setEdited(false);
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ challengeId, shaderLanguage, regions: code.regions }),
        signal: abort.signal,
      });
      // The session ended since the page was loaded.
      if (response.status === 401) return void login.ask().then((loggedIn) => (loggedIn ? start() : undefined));
      if (!response.ok) {
        const { error, retryAfterSeconds } = await response.json();
        const refused = t.refused[error]?.(retryAfterSeconds);
        return refused ? setNotice(refused) : setResult(SYSTEM_ERROR);
      }
      let finished: RunResult = SYSTEM_ERROR;
      let unsaved = false;
      for await (const message of readLines<RunMessage>(response.body!)) {
        if ("queued" in message) setNotice(t.waiting(message.queued));
        if ("started" in message) setNotice(null);
        if ("result" in message) {
          finished = message.result;
          unsaved = !message.progress && finished.status !== "system_error";
        }
      }
      setNotice(unsaved ? t.notSaved : null);
      setResult(finished);
      router.refresh(); // The page also shows the progress.
    } catch {
      setNotice(null);
      if (!abort.signal.aborted) setResult(SYSTEM_ERROR);
    } finally {
      setCancel(null);
    }
  }

  /** Opens the file first: a line that is not on the page cannot be scrolled to. */
  function show(place: Place) {
    flushSync(() => setFile(place.file));
    showLine(place);
  }

  return (
    <section className="challenge" aria-label="Challenge">
      <div>
        {canChooseShaderLanguage && <ShaderLanguageSwitch current={shaderLanguage} label={t.shaderLanguage} disabled={cancel !== null} />}
        <CodeEditor
          t={t}
          files={files}
          regions={code.regions}
          canEdit={code.isReady}
          errors={edited || !result ? [] : result.diagnostics}
          current={file}
          onShow={setFile}
          onChange={(id, text) => {
            setEdited(true);
            code.edit(id, text);
          }}
        />
      </div>
      <div className="output">
        <div className="actions">
          <button type="button" onClick={run} disabled={cancel !== null}>
            {cancel ? t.running : "Run"}
          </button>
          {cancel && <button type="button" className="quiet" onClick={cancel}>{t.cancelRun}</button>}
          <ResetButton t={t} disabled={!code.isChanged} onReset={() => { setEdited(true); code.reset(); }} />
        </div>
        <div aria-live="polite">{notice && <p className="notice">{notice}</p>}{result && <Verdict t={t} result={result} checkTitles={checkTitles} />}{passedNote && result?.status === "passed" && <p className="passed-note">{passedNote}</p>}</div>
        {sampleImage && <div className="pictures"><Images t={t} actual={result?.image ?? null} wrong={result?.frames?.wrong ?? []} sample={sampleImage} /></div>}
        {result && <Details t={t} result={result} onShow={show} />}
      </div>
    </section>
  );
}

function ResetButton({ t, disabled, onReset }: { t: Messages; disabled: boolean; onReset: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="quiet" aria-disabled={disabled} onClick={() => !disabled && dialog.current!.showModal()}>{t.reset}</button>
      <dialog ref={dialog} aria-label={t.reset}>
        <p>{t.resetQuestion}</p>
        <form method="dialog" className="actions">
          <button onClick={onReset}>{t.resetConfirm}</button>
          <button className="quiet" autoFocus>{t.cancel}</button>
        </form>
      </dialog>
    </>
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
      {result.frames && result.frames.drawn !== result.frames.expected && <p>{t.frameCount(result.frames.drawn, result.frames.expected)}</p>}
      {notValidated && <p>{t.notValidated}</p>}
    </>
  );
}

function Details({ t, result, onShow }: { t: Messages; result: RunResult; onShow: (place: Place) => void }) {
  const logs = result.steps.filter((step) => step.log.trim());
  return (
    <div className="details">
      {result.diagnostics.length > 0 && (
        <>
          <h3>{t.codeErrors}</h3>
          <ul className="diagnostics">
            {result.diagnostics.map(({ file, line, message }, index) => (
              <li key={index}>
                <button type="button" onClick={() => onShow({ file, line })}>{t.place(file, line)}</button>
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
