import { MAX_DURATION, SAMPLE_INTERVAL } from "./analysis";
import { COURT_CORNERS, type Format, type Point, type Quad } from "./court";
import type { Detector } from "./detector";
import { cropFor, feetOf, shirtColour, type Rect } from "./frame";
import { homography, project } from "./homography";
import { findShots, flightReader, FRAME_GAP, SEARCH_WIDTH, type PeopleSample, type Shot } from "./shuttle";
import { finishTracks, Tracker, type Detection, type Frame, type Track } from "./tracking";
import { INPUT_SIZE, letterbox, PAD_VALUE, type Box } from "./yolox";

/*
 * Reading a clip, in two passes over the page's own video element, so the file is read where it is
 * and never uploaded. First the players: step through the clip five times a second, find the
 * people in each frame, put their feet on the court and hand them to the tracker. Then the
 * shuttle: play the clip through once and look at every frame for the small white thing that moves.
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

export type Reading = {
  tracks: Track[];
  duration: number;
  interval: number;
  /** Everyone found in each sample, in frame pixels, with the player slot they were given: where the shuttle is not. */
  people: PeopleSample[];
};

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
  const people: PeopleSample[] = [];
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
    // The tracker answers with the very feet it was given, so a box's player is the slot holding its feet.
    people.push({
      time: (index + 0.5) * SAMPLE_INTERVAL,
      people: boxes.map((box, k) => {
        const slot = positions.findIndex((point) => point !== null && point.x === detections[k].x && point.y === detections[k].y);
        return { x: box.x, y: box.y, width: box.width, height: box.height, slot: slot < 0 ? null : slot };
      }),
    });
    onProgress({ done: Math.min(total, (index + 1) * SAMPLE_INTERVAL), total, boxes, positions });

    await yieldToPage();
  }

  return { tracks: finishTracks(frames, format), duration: total, interval: SAMPLE_INTERVAL, people };
}

/** With no new frame for this long while the page is in view, the clip has stopped playing for good. */
const STALLED_AFTER = 15_000;
const PROGRESS_EVERY = 0.2;
/** Every this many frames: were too many of them missed because the one before was still being read? Then play slower. */
const PACE_CHECK = 45;
const MISSED_SHARE = 0.15;
const SLOWEST_RATE = 0.25;
/** With fewer of the clip's frames read than this share, the pass did not see the clip: it has no answer, not "no shots". */
const READ_ENOUGH = 0.5;

/** Shots are read from frames as they are played: a browser that does not hand them over cannot read shots. */
export function canReadShots(): boolean {
  return typeof HTMLVideoElement !== "undefined" && "requestVideoFrameCallback" in HTMLVideoElement.prototype;
}

/**
 * Plays the clip through once, muted, and reads the shots from it. `people` is what `readClip`
 * answered. Playback waits while the page is hidden (a hidden page is handed no frames) and slows
 * down on a device that cannot keep up. Rejects with the signal's reason when cancelled.
 */
export async function readShots(
  video: HTMLVideoElement,
  options: { format: Format; people: PeopleSample[]; signal: AbortSignal; onProgress: (done: number, total: number) => void },
): Promise<Shot[]> {
  const { format, signal, onProgress } = options;
  const total = readableDuration(video);
  const scale = SEARCH_WIDTH / video.videoWidth;
  const width = SEARCH_WIDTH;
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  const samples: PeopleSample[] = options.people.map((sample) => ({
    time: sample.time,
    people: sample.people.map((person) => ({
      x: person.x * scale,
      y: person.y * scale,
      width: person.width * scale,
      height: person.height * scale,
      slot: person.slot,
    })),
  }));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser cannot read video frames");

  /*
   * A frame as a small picture. Drawing a 4K frame straight onto the canvas copies all of it out
   * of the graphics card first (about 25 ms, most of the time a frame is on screen), so the card
   * is asked to shrink it. It does that roughly, two pixels by two, and a shuttle is small: it is
   * shrunk to twice the search size there and the last halving is the canvas's, which averages.
   */
  const roughWidth = Math.min(video.videoWidth, width * 2);
  const roughHeight = Math.min(video.videoHeight, height * 2);
  let shrinkOnCard = typeof createImageBitmap === "function";
  async function grab(): Promise<Uint8ClampedArray> {
    if (shrinkOnCard) {
      try {
        const bitmap = await createImageBitmap(video, { resizeWidth: roughWidth, resizeHeight: roughHeight, resizeQuality: "low" });
        context!.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();
        return context!.getImageData(0, 0, width, height).data;
      } catch {
        shrinkOnCard = false;
      }
    }
    context!.drawImage(video, 0, 0, width, height);
    return context!.getImageData(0, 0, width, height).data;
  }

  const reader = flightReader(width, height, samples);
  // Frames the clip offered, and those of them that were read.
  let offeredInAll = 0;
  let read = 0;
  let reported = -PROGRESS_EVERY;
  function take(time: number, rgba: Uint8ClampedArray) {
    reader.add(time, rgba);
    read += 1;
    if (time - reported >= PROGRESS_EVERY) {
      reported = time;
      onProgress(time, total);
    }
  }

  signal.throwIfAborted();
  await seek(video, 0, signal);
  video.muted = true;
  video.playbackRate = 1;

  try {
    await new Promise<void>((resolve, reject) => {
      let handle = 0;
      let over = false;
      let busy = false;
      let newest = Number.NEGATIVE_INFINITY;
      let offered = 0;
      let missed = 0;
      let lastFrame = performance.now();
      const cleanUp = () => {
        over = true;
        video.cancelVideoFrameCallback(handle);
        clearInterval(watchdog);
        video.removeEventListener("ended", onEnded);
        video.removeEventListener("error", onError);
        signal.removeEventListener("abort", onAbort);
        document.removeEventListener("visibilitychange", onVisibility);
        video.pause();
      };
      const fail = (problem: unknown) => {
        if (over) return;
        cleanUp();
        reject(problem);
      };
      const onEnded = () => {
        if (over) return;
        cleanUp();
        resolve();
      };
      const onError = () => fail(new Error("The video stopped playing"));
      const onAbort = () => fail(signal.reason);
      const play = () => {
        video.play().catch((problem) => {
          // A pause that came in first (the page was hidden again, or the clip is over) is not a failure.
          if (!document.hidden) fail(problem);
        });
      };
      const onVisibility = () => {
        lastFrame = performance.now();
        if (document.hidden) video.pause();
        else play();
      };
      const onFrame: VideoFrameRequestCallback = (_now, metadata) => {
        lastFrame = performance.now();
        const time = metadata.mediaTime;
        if (time >= total) {
          onEnded();
          return;
        }
        handle = video.requestVideoFrameCallback(onFrame);
        if (time - newest < FRAME_GAP) return;
        offered += 1;
        offeredInAll += 1;
        if (busy) {
          missed += 1;
        } else {
          busy = true;
          newest = time;
          grab()
            .then((rgba) => {
              busy = false;
              if (!over) take(time, rgba);
            })
            .catch(fail);
        }
        if (offered >= PACE_CHECK) {
          if (missed > offered * MISSED_SHARE && video.playbackRate > SLOWEST_RATE) video.playbackRate /= 2;
          offered = 0;
          missed = 0;
        }
      };
      const watchdog = setInterval(() => {
        if (!document.hidden && performance.now() - lastFrame > STALLED_AFTER) fail(new Error("The video stopped handing over frames"));
      }, 1000);
      video.addEventListener("ended", onEnded);
      video.addEventListener("error", onError);
      signal.addEventListener("abort", onAbort);
      document.addEventListener("visibilitychange", onVisibility);
      handle = video.requestVideoFrameCallback(onFrame);
      if (!document.hidden) play();
    });
  } finally {
    video.playbackRate = 1;
  }

  if (read < offeredInAll * READ_ENOUGH) throw new Error("Too few of the clip's frames could be read");
  onProgress(total, total);
  return findShots(reader.flights(), samples, format);
}
