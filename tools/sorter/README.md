# The on-device sorter

A small text classifier that says what kind each line of someone's notes is. It is
[all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) (Apache 2.0) with a
13-way classifier on top, trained on `train.json` and squeezed to 23 MB.

- `train.json`: about 1,200 made-up notes (6,900 lines), written and labelled by online AI models. No real person's notes.
- `check.json`: 68 lines written for testing, each labelled with what it could reasonably be (`fix|step` accepts either). Never trained on.
- `prepare.mjs`: runs before each build; copies in the runtime (onnxruntime-web, MIT) that runs the model.

| | `check.json` | 150 held-out made-up notes |
|---|---|---|
| Rules only | 10 of 68 | |
| This model, in the app | 51 of 68 | about 66% |
| Online model | 65 of 68 | |

The held-out notes accept only one answer per line, so that score is the stricter one. Both sets are
synthetic; expect real notes to be harder. Below 60% confidence the model was right less than half
the time, so the app marks those lines.

To train again (about ten minutes on a laptop):

```bash
pip install torch transformers onnx onnxruntime
python tools/sorter/train.py /tmp/sorter
```

Then copy `model.onnx` and `vocab.txt` from there to `public/sorter/`, and raise the number in
`CACHE` in `lib/sorter.ts` so browsers fetch the new one.
