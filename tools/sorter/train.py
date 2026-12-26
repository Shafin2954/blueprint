"""Train the on-device sorter. See README.md. Usage: python train.py OUT_DIR [--quick]"""
import json, random, sys
from pathlib import Path

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

BASE = "sentence-transformers/all-MiniLM-L6-v2"
here, out, quick = Path(__file__).parent, Path(sys.argv[1]), "--quick" in sys.argv
out.mkdir(parents=True, exist_ok=True)
random.seed(0), torch.manual_seed(0)
notes = json.loads((here / "train.json").read_text())
check = json.loads((here / "check.json").read_text())
kinds = sorted({l["kind"] for n in notes for l in n})  # the order LABELS in lib/sorter.ts relies on


def context(lines, j):
    """A line, and what's around it. Keep in step with withContext in lib/sorter.ts."""
    at = lambda k: lines[k].strip().lower() if 0 <= k < len(lines) else ""
    return at(j), (f"first: {at(0)}" if j else "first line") + f" | before: {at(j - 1)} | after: {at(j + 1)}"


order = list(range(len(notes)))
random.Random(1).shuffle(order)
held, rest = order[:150], order[150:]
rows = lambda ids: [(*context([l["text"] for l in notes[i]], j), kinds.index(l["kind"])) for i in ids for j, l in enumerate(notes[i])]
data = rows(rest)[:64] if quick else rows(rest)

tok = AutoTokenizer.from_pretrained(BASE)
model = AutoModelForSequenceClassification.from_pretrained(BASE, num_labels=len(kinds), attn_implementation="eager")
enc = lambda b: tok([x[0] for x in b], [x[1] for x in b], padding=True, truncation=True, max_length=80, return_tensors="pt")


def guess(pairs):
    model.eval()
    with torch.no_grad():
        return [kinds[k] for i in range(0, len(pairs), 64) for k in model(**enc(pairs[i : i + 64])).logits.argmax(-1).tolist()]


EPOCHS, SIZE = 1 if quick else 4, 32
opt = torch.optim.AdamW([
    {"params": [p for n, p in model.named_parameters() if "classifier" not in n], "lr": 8e-5},
    {"params": model.classifier.parameters(), "lr": 1e-3},
], weight_decay=0.01)
steps = EPOCHS * (len(data) // SIZE + 1)
plan = get_linear_schedule_with_warmup(opt, steps // 10, steps)
for _ in range(EPOCHS):
    random.shuffle(data)
    model.train()
    for i in range(0, len(data), SIZE):
        b = data[i : i + SIZE]
        model(**enc(b), labels=torch.tensor([x[2] for x in b])).loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step(), plan.step(), opt.zero_grad()

test = rows(held)
print("held-out:", sum(g == kinds[t[2]] for g, t in zip(guess(test), test)), "of", len(test))
for name, group in check.items():
    pairs = [(context([l[0] for l in n], j), l[1].split("|")) for n in group for j, l in enumerate(n)]
    print("check", name, sum(g in ok for g, (_, ok) in zip(guess([p for p, _ in pairs]), pairs)), "of", len(pairs))


class Plain(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.model = model

    def forward(self, input_ids, attention_mask, token_type_ids):
        return self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids).logits


names = ["input_ids", "attention_mask", "token_type_ids"]
sample = enc([("a b", "x"), ("c d e", "y z")])
model.eval()
torch.onnx.export(Plain(), tuple(sample[n] for n in names), str(out / "full.onnx"), input_names=names, output_names=["logits"],
                  dynamic_axes={**{n: {0: "rows", 1: "cols"} for n in names}, "logits": {0: "rows"}}, opset_version=17, dynamo=False)
quantize_dynamic(out / "full.onnx", out / "model.onnx", weight_type=QuantType.QInt8, per_channel=True)
vocab = tok.get_vocab()
(out / "vocab.txt").write_text("\n".join(sorted(vocab, key=vocab.get)) + "\n")
