// The image of a Run next to the sample. With several frames both play together, so they always show the same one.
import { useEffect, useState } from "react";
import type { Messages } from "../../messages";

const FRAMES_PER_SECOND = 15;

/** Several frames are below each other in one image. */
export type SampleImage = { src: string; width: number; height: number; frames: number };
type ImagesProps = { t: Messages; actual: string | null; sample: SampleImage; /** Frames that differ from the sample. */ wrong: number[] };

export function Images({ t, actual, sample, wrong }: ImagesProps) {
  const { frames } = sample;
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (frames > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, [frames]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame((current) => (current + 1) % frames), 1000 / FRAMES_PER_SECOND);
    return () => clearInterval(timer);
  }, [playing, frames]);

  function show(index: number) {
    setPlaying(false);
    setFrame(index);
  }

  return (
    <>
      {wrong.length > 0 && (
        <p className="wrong-frames">
          {t.wrongFrames}{" "}
          {toRanges(wrong).map(([first, last]) => (
            <button key={first} type="button" onClick={() => show(first)}>{t.frameRange(first, last)}</button>
          ))}
        </p>
      )}
      <div className="images">
        {actual && <Picture src={`data:image/png;base64,${actual}`} alt={t.resultImage} caption={t.result} size={sample} frame={frame} />}
        <Picture src={sample.src} alt={t.sampleImage} caption={t.sampleImage} size={sample} frame={frame} />
      </div>
      {frames > 1 && (
        <div className="player">
          <button type="button" className="quiet" onClick={() => setPlaying(!playing)}>{playing ? t.pause : t.play}</button>
          <input type="range" aria-label="Frame" min={0} max={frames - 1} value={frame} onChange={(event) => show(Number(event.target.value))} />
          <output>Frame {frame}</output>
        </div>
      )}
    </>
  );
}

type PictureProps = { src: string; alt: string; caption: string; size: SampleImage; frame: number };

function Picture({ src, alt, caption, size: { width, height, frames }, frame }: PictureProps) {
  return (
    <figure>
      <div className="frame" style={{ aspectRatio: `${width} / ${height}` }}>
        <img src={src} alt={alt} width={width} height={height * frames} style={{ transform: `translateY(${(-100 * frame) / frames}%)` }} />
      </div>
      <figcaption aria-hidden="true">{caption}</figcaption>
    </figure>
  );
}

/** [3, 4, 5, 9] becomes [[3, 5], [9, 9]]. */
function toRanges(numbers: number[]): [number, number][] {
  const ranges: [number, number][] = [];
  for (const number of numbers) {
    const last = ranges.at(-1);
    if (last && last[1] === number - 1) last[1] = number;
    else ranges.push([number, number]);
  }
  return ranges;
}
