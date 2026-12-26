// Runs the on-device sorter off the main thread. It is handed everything it needs (the
// runtime, the model, the numbers to read) and never fetches anything itself.
let ort;
let session;

self.onmessage = async ({ data }) => {
  try {
    if (data.model) {
      const url = URL.createObjectURL(new Blob([data.runtime], { type: "text/javascript" }));
      ort = await import(url);
      URL.revokeObjectURL(url);
      ort.env.wasm.numThreads = 1; // more needs headers a plain static host can't send
      ort.env.wasm.wasmBinary = data.wasm;
      session = await ort.InferenceSession.create(new Uint8Array(data.model), { executionProviders: ["wasm"] });
      self.postMessage({ id: data.id });
      return;
    }
    const { ids, types, mask, rows, cols } = data;
    const t = (a) => new ort.Tensor("int64", a, [rows, cols]);
    const { logits } = await session.run({ input_ids: t(ids), attention_mask: t(mask), token_type_ids: t(types) });
    self.postMessage({ id: data.id, logits: Array.from(logits.data) });
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e?.message ?? e) });
  }
};
