import { MAX_DURATION, SAMPLE_INTERVAL } from "./analysis";
import { COURT_CORNERS, type Format, type Point, type Quad } from "./court";
import type { Detector } from "./detector";
import { cropFor, feetOf, shirtColour, type Rect } from "./frame";
import { homography, project } from "./homography";
import { finishTracks, Tracker, type Detection, type Frame, type Track } from "./tracking";
import { INPUT_SIZE, letterbox, PAD_VALUE, type Box } from "./yolox";

/*
 * Reading a clip: step through it five times a second, find the people in each frame, put their
 * feet on the court and hand them to the tracker. Runs on the page's own video element, so the
 * file is read where it is and never uploaded.
 */

export type Progress = {
  /** Seconds of the clip read so far, and to be read in all. */
  done: number;
  total: number;
  /** People found in the latest frame, in frame pixels: drawn over the video while it is read. */
  boxes: Box[];
  /** Where each player slot is in the latest frame, in court metres. */
  positions: Frame;
};

export type Reading = { tracks: Track[]; duration: number; interval: number };

/** A seek that has not answered after this long never will: some files stall without an error. */
const SEEK_TIMEOUT = 20_000;

function seek(video: HTMLVideoElement, seconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanUp = () => {
      clearTimeout(watchdog);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    const onSeeked = () => {
      cleanUp();
      resolve();
    };
    const onError = () => {
      cleanUp();
      reject(new Error("The video could not be read at this point"));
    };
    const onAbort = () => {
      cleanUp();
      reject(signal.reason);
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    signal.addEventListener("abort", onAbort);
    const watchdog = setTimeout(() => {
      cleanUp();
      reject(new Error(`The video did not move to ${seconds.toFixed(1)} s`));
    }, SEEK_TIMEOUT);
    try {
      video.currentTime = seconds;
    } catch (error) {
      cleanUp();
      reject(error);
    }
  });
}

/**
 * Lets the page paint and take input between frames: the detector runs on this thread. A message,
 * not a timer: timers are held back to one a second while the tab is in the background.
 */
function yieldToPage(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

/** How much of the clip the experiment reads, in seconds. */
export function readableDuration(video: HTMLVideoElement): number {
  return Math.min(video.duration, MAX_DURATION);
}

/**
 * `corners` are the court's corners in frame pixels (near left, near right, far right, far left).
 * Rejects with the signal's reason when cancelled.
 */
export async function readClip(
  video: HTMLVideoElement,
  detector: Detector,
  options: { format: Format; corners: Quad; signal: AbortSignal; onProgress: (progress: Progress) => void },
): Promise<Reading> {
  const { format, corners, signal, onProgress } = options;
  const toCourt = homography(corners, COURT_CORNERS);
  if (!toCourt) throw new Error("The marked corners do not span a court");

  const crop: Rect = cropFor(corners, video.videoWidth, video.videoHeight);
  const fit = letterbox(crop.width, crop.height);
  const canvas = document.createElement("canvas");
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser cannot read video frames");

  const total = readableDuration(video);
  const tracker = new Tracker(format, SAMPLE_INTERVAL);
  const frames: Frame[] = [];
  video.pause();

  for (let index = 0; (index + 0.5) * SAMPLE_INTERVAL < total; index += 1) {
    signal.throwIfAborted();
    await seek(video, (index + 0.5) * SAMPLE_INTERVAL, signal);

    context.fillStyle = `rgb(${PAD_VALUE} ${PAD_VALUE} ${PAD_VALUE})`;
    context.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
    context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, fit.width, fit.height);
    const pixels = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;

    // Boxes come back in the crop's pixels; the frame's own pixels are what the corners were marked in.
    const found = await detector.detect(pixels, fit.scale);
    const boxes = found.map((box) => ({ ...box, x: box.x + crop.x, y: box.y + crop.y }));
    const detections: Detection[] = boxes.map((box, k) => {
      const feet: Point = project(toCourt, feetOf(box));
      const inInput = {
        x: found[k].x * fit.scale,
        y: found[k].y * fit.scale,
        width: box.width * fit.scale,
        height: box.height * fit.scale,
      };
      return { ...feet, score: box.score, colour: shirtColour(pixels, inInput) };
    });
    const positions = tracker.push(detections);
    frames.push(positions);
    onProgress({ done: Math.min(total, (index + 1) * SAMPLE_INTERVAL), total, boxes, positions });

    await yieldToPage();
  }

  return { tracks: finishTracks(frames, format), duration: total, interval: SAMPLE_INTERVAL };
}
