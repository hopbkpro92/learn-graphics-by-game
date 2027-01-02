"use client";

// The files of a Challenge. Every region the Learner may edit is a plain textarea over its colored copy, so the
// browser's own editing, undo, input methods and Tab key all work as they do everywhere else.
import type { StarterFile } from "@lgbg/content";
import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { CodeLines, highlight } from "../../highlight";
import type { Messages } from "../../messages";

export type Place = { file: string; line: number };

const lineId = ({ file, line }: Place) => `line-${file}-${line}`;

export const showLine = (place: Place) => document.getElementById(lineId(place))?.scrollIntoView({ block: "center" });

export const isEditable = ({ segments }: Pick<StarterFile, "segments">) => segments.some(({ kind }) => kind === "region");

type CodeEditorProps = {
  t: Messages;
  files: StarterFile[];
  regions: Record<string, string>;
  canEdit: boolean;
  errors: Place[];
  /** The file being shown. */
  current: string;
  onShow: (file: string) => void;
  onChange: (region: string, code: string) => void;
};

export function CodeEditor({ t, files, regions, canEdit, errors, current, onShow, onChange }: CodeEditorProps) {
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);

  function moveBetweenTabs(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (files.findIndex(({ name }) => name === current) + step + files.length) % files.length;
    onShow(files[next].name);
    (tabs.current!.children[next] as HTMLElement).focus();
  }

  return (
    <div>
      <div className="file-tabs" role="tablist" aria-label={t.files} ref={tabs} onKeyDown={moveBetweenTabs}>
        {files.map(({ name, segments }, index) => {
          const count = errors.filter(({ file }) => file === name).length;
          return (
            <button
              key={name}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-controls={`${id}-file-${index}`}
              aria-selected={name === current}
              tabIndex={name === current ? 0 : -1}
              onClick={() => onShow(name)}
            >
              {name}
              {!isEditable({ segments }) && <small>{t.readOnly}</small>}
              {count > 0 && <span className="error-count">{t.errorCount(count)}</span>}
            </button>
          );
        })}
      </div>
      {files.map((file, index) => (
        <div key={file.name} role="tabpanel" id={`${id}-file-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={file.name !== current}>
          <SourceFile
            t={t}
            file={file}
            regions={regions}
            canEdit={canEdit}
            errorLines={errors.filter((error) => error.file === file.name).map(({ line }) => line)}
            shown={file.name === current}
            onChange={onChange}
          />
        </div>
      ))}
    </div>
  );
}

type SourceFileProps = Pick<CodeEditorProps, "t" | "regions" | "canEdit" | "onChange"> & { file: StarterFile; errorLines: number[]; shown: boolean };

function SourceFile({ t, file, regions, canEdit, errorLines, shown, onChange }: SourceFileProps) {
  const body = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  // The region can be far down the file, so start with it in view.
  useEffect(() => {
    const region = body.current?.querySelector<HTMLElement>(".region");
    if (!shown || seen.current || !body.current || !region) return;
    seen.current = true;
    body.current.scrollTop = region.offsetTop - body.current.clientHeight / 3;
  }, [shown]);

  const texts = file.segments.map((segment) => (segment.kind === "fixed" ? segment.text : regions[segment.id]));
  const colored = highlight(texts.join("\n"));
  let nextLine = 1;
  return (
    // Focusable, so the keyboard can scroll through the code that cannot be edited.
    <div className="file-body" ref={body} tabIndex={0} role="group" aria-label={file.name}>
      {file.segments.map((segment, index) => {
        const firstLine = nextLine;
        nextLine += texts[index].split("\n").length;
        const code = <CodeLines lines={colored.slice(firstLine - 1, nextLine - 1)} />;
        return (
          <div key={index} className={`segment ${segment.kind}`}>
            <pre className="line-numbers" aria-hidden="true">
              {Array.from({ length: nextLine - firstLine }, (_, i) => firstLine + i).map((line) => (
                <span key={line} id={lineId({ file: file.name, line })} className={`line-number${errorLines.includes(line) ? " error" : ""}`}>
                  {line}
                </span>
              ))}
            </pre>
            {segment.kind === "fixed" ? (
              <pre>{code}</pre>
            ) : (
              <div className="editable">
                <pre aria-hidden="true">{code}</pre>
                <textarea
                  aria-label={t.editableRegion(segment.id)}
                  value={texts[index]}
                  readOnly={!canEdit}
                  rows={1}
                  wrap="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  onKeyDown={keepIndentation}
                  onChange={(event) => onChange(segment.id, event.target.value)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Enter starts the next line where this one starts. Tab is left alone: it is how the keyboard leaves the editor. */
function keepIndentation(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const { value, selectionStart } = event.currentTarget;
  const indentation = value.slice(value.lastIndexOf("\n", selectionStart - 1) + 1, selectionStart).match(/^[ \t]*/)![0];
  if (!indentation) return;
  event.preventDefault();
  // Deprecated, but the only way to insert text that the browser's undo knows about.
  document.execCommand("insertText", false, `\n${indentation}`);
}
