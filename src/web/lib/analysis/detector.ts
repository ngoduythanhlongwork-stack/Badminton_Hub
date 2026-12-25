import { decodePeople, INPUT_SIZE, toInput, type Box } from "./yolox";

/*
 * The person detector, run in the browser by ONNX Runtime Web (WebAssembly). The runtime's .wasm and
 * the model are static files this app serves itself (`npm run analysis:assets` puts them under
 * public/), so nothing is fetched from a third party and no frame leaves the device.
 */

const MODEL_URL = "/models/yolox_tiny.onnx";
const RUNTIME_PATH = "/ort/";

/** The model or its runtime could not be loaded: the assets step was not run for this build, or the network failed. */
export class DetectorUnavailableError extends Error {}

export type Detector = {
  /** `pixels` is the model's input picture as canvas RGBA; boxes come back divided by `scale`. */
  detect(pixels: Uint8ClampedArray, scale: number): Promise<Box[]>;
  release(): Promise<void>;
};

export async function loadDetector(): Promise<Detector> {
  let model: Uint8Array;
  try {
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error(`Model answered ${response.status}`);
    model = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw new DetectorUnavailableError(error instanceof Error ? error.message : "The model could not be fetched");
  }

  // Loaded on demand: the runtime is large and only this screen needs it.
  const ort = await import("onnxruntime-web/wasm");
  ort.env.wasm.wasmPaths = RUNTIME_PATH;
  // One thread needs no cross-origin isolation headers, and the "tiny" model is fast enough on one.
  ort.env.wasm.numThreads = 1;

  let session: Awaited<ReturnType<typeof ort.InferenceSession.create>>;
  try {
    session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  } catch (error) {
    throw new DetectorUnavailableError(error instanceof Error ? error.message : "The detector could not start");
  }
  const [inputName] = session.inputNames;
  const [outputName] = session.outputNames;

  return {
    async detect(pixels, scale) {
      const input = new ort.Tensor("float32", toInput(pixels), [1, 3, INPUT_SIZE, INPUT_SIZE]);
      const result = await session.run({ [inputName]: input });
      return decodePeople(result[outputName].data as Float32Array, scale);
    },
    release: () => session.release(),
  };
}
