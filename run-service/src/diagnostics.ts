// Finds where the compilers say the errors are. The files they compile are the ones the Learner sees, line for line.

export type Diagnostic = { file: string; line: number; column: number; message: string };

// g++:    main.cpp:112:33: error: 'oops' was not declared in this scope
// slangc: error[E30015]: undefined identifier
//           --> shader.slang:19:12
//            |
//         19 | return oops;
//            |        ^^^^ undefined identifier 'oops'.
// glslang: ERROR: shader.frag:7: 'oops' : undeclared identifier
const CPP_ERROR = /^([\w.-]+):(\d+):(\d+): (?:fatal )?error: (.*)$/gm;
const SLANG_ERROR = /^error\[\w+\]: (.*)\n\s*--> ([\w.-]+):(\d+):(\d+)((?:\n\s*\d*\s*\|.*)*)/gm;
const GLSL_ERROR = /^ERROR: ([\w.-]+):(\d+): (.*?) *$/gm;

export function readDiagnostics(step: "shader" | "compile", log: string, files: string[]): Diagnostic[] {
  const found =
    step === "compile"
      ? [...log.matchAll(CPP_ERROR)].map(([, file, line, column, message]) => ({ file, line, column, message }))
      : files.some((name) => /\.(vert|frag|comp)$/.test(name))
      ? [...log.matchAll(GLSL_ERROR)]
          .map(([, file, line, message]) => ({ file, line, column: 1, message: message.replace(/^'' : +/, "") })) // It names no column.
          .filter(({ message }) => message !== "compilation terminated") // Follows another error.
      : [...log.matchAll(SLANG_ERROR)].map(([, title, file, line, column, excerpt]) => ({
          file, line, column, message: excerpt.match(/\|\s*\^+ +(.+)$/m)?.[1] ?? title,
        }));
  return found
    .filter(({ file }) => files.includes(file))
    .map(({ line, column, ...rest }) => ({ ...rest, line: Number(line), column: Number(column) }));
}
