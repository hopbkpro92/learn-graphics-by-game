// Colors C++, Slang and GLSL by their words alone. It never changes the text, so a wrong guess costs only a color.
const TOKEN = new RegExp(
  [
    /(?<comment>\/\/.*|\/\*[\s\S]*?(?:\*\/|(?![\s\S])))/,
    /(?<string>"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)/,
    /(?<keyword>^[ \t]*#[ \t]*\w+|\b(?:alignas|auto|break|case|catch|cbuffer|class|const|constexpr|continue|default|delete|discard|do|else|enum|false|for|if|import|in|inline|inout|namespace|new|nullptr|operator|out|private|public|return|sizeof|static|static_cast|reinterpret_cast|struct|switch|template|this|true|typedef|typename|uniform|using|virtual|while)\b|\blayout(?=\s*\())/,
    /(?<number>\b(?:0[xX][\da-fA-F']+|\d[\d']*(?:\.\d*)?(?:[eE][+-]?\d+)?)[uUlLfFhH]*\b)/,
    /(?<type>\b(?:Vk[A-Z]\w*|(?:void|bool|char|double|u?int|float|half|size_t)(?:\d(?:x\d)?)?|u?int(?:8|16|32|64)_t|SV_\w+|(?:RW)?(?:StructuredBuffer|Texture2D|ByteAddressBuffer)|ConstantBuffer|SamplerState|ParameterBlock|[biud]?vec[234]|mat[234](?:x[234])?|sampler2D|gl_[A-Z]\w+)\b)/,
    /(?<constant>\bVK_[A-Z]\w*\b)/,
    /(?:[A-Za-z_]\w*)/,
  ].map(({ source }) => source).join("|"),
  "gm",
);

type Token = { kind?: string; text: string };

/** One list of tokens per line. A comment over several lines becomes one token on each. */
export function highlight(source: string): Token[][] {
  const lines: Token[][] = [[]];
  const add = (text: string, kind?: string) =>
    text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ kind, text: part });
    });
  let end = 0;
  for (const match of source.matchAll(TOKEN)) {
    const kind = Object.entries(match.groups!).find(([, text]) => text !== undefined)?.[0];
    if (!kind) continue;
    add(source.slice(end, match.index));
    add(match[0], kind);
    end = match.index + match[0].length;
  }
  add(source.slice(end));
  return lines;
}

export function CodeLines({ lines }: { lines: Token[][] }) {
  return lines.map((tokens, line) => (
    <span key={line} className="code-line">
      {tokens.map(({ kind, text }, index) => (kind ? <span key={index} className={`tok-${kind}`}>{text}</span> : text))}
      {"\n"}
    </span>
  ));
}
