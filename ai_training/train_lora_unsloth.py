#!/usr/bin/env python3
"""
DealLen QLoRA Tool-Calling Fine-Tuning Script (Unsloth + TRL)
-------------------------------------------------------------
Chạy tốt trên Google Colab Free (GPU T4 15GB VRAM) hoặc GPU máy cá nhân >= 12GB.

Cài thư viện trên Colab / máy có GPU NVIDIA:
    pip install unsloth trl datasets accelerate bitsandbytes

Chạy huấn luyện:
    python ai_training/train_lora_unsloth.py \
        --train-file ai_training/dataset/train.jsonl \
        --model unsloth/Qwen2.5-7B-Instruct-bnb-4bit \
        --output-dir ai_training/checkpoints/deallen-qwen25-7b \
        --export-gguf
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List


def load_jsonl(path: Path) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="Fine-tune QLoRA Tool-Calling cho DealLen AI Agent.")
    parser.add_argument("--train-file", default="ai_training/dataset/train.jsonl")
    parser.add_argument("--model", default="unsloth/Qwen2.5-7B-Instruct-bnb-4bit")
    parser.add_argument("--output-dir", default="ai_training/checkpoints/deallen-agent")
    parser.add_argument("--max-seq-length", type=int, default=4096)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--export-gguf", action="store_true", help="Xuất thêm file GGUF Q4_K_M để chạy trên Ollama.")
    args = parser.parse_args()

    # Import lười để file vẫn đọc/kiểm tra cú pháp được trên máy chưa cài GPU stack
    from datasets import Dataset
    from trl import SFTConfig, SFTTrainer
    from unsloth import FastLanguageModel
    from unsloth.chat_templates import train_on_responses_only

    print(f"[1/5] Đang nạp base model 4-bit: {args.model}")
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.model,
        max_seq_length=args.max_seq_length,
        dtype=None,
        load_in_4bit=True,
    )

    print("[2/5] Gắn adapter LoRA cho các tầng attention + MLP")
    model = FastLanguageModel.get_peft_model(
        model,
        r=args.lora_r,
        target_modules=[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
        ],
        lora_alpha=args.lora_r * 2,
        lora_dropout=0.0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=42,
    )

    print(f"[3/5] Đang chuẩn hóa dataset từ {args.train_file} theo chat_template có <tools>")
    raw_rows = load_jsonl(Path(args.train_file))
    formatted_texts: List[str] = []
    for row in raw_rows:
        text = tokenizer.apply_chat_template(
            row["messages"],
            tools=row.get("tools"),
            tokenize=False,
            add_generation_prompt=False,
        )
        formatted_texts.append(text)

    dataset = Dataset.from_dict({"text": formatted_texts})

    print("[4/5] Bắt đầu SFTTrainer (chỉ tính loss trên phần Assistant & Tool Call)")
    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=dataset,
        args=SFTConfig(
            dataset_text_field="text",
            max_seq_length=args.max_seq_length,
            per_device_train_batch_size=2,
            gradient_accumulation_steps=4,
            warmup_ratio=0.1,
            num_train_epochs=args.epochs,
            learning_rate=args.lr,
            logging_steps=5,
            optim="adamw_8bit",
            weight_decay=0.01,
            lr_scheduler_type="cosine",
            seed=42,
            output_dir=args.output_dir,
            report_to="none",
        ),
    )

    # CỰC KỲ QUAN TRỌNG: Chỉ tính loss trên lượt trả lời của assistant (gồm <tool_call> và text),
    # không tính loss trên system prompt / tool schema / kết quả tool trả về.
    trainer = train_on_responses_only(
        trainer,
        instruction_part="<|im_start|>user\n",
        response_part="<|im_start|>assistant\n",
    )

    trainer.train()

    print(f"[5/5] Lưu LoRA adapter vào {args.output_dir}")
    model.save_pretrained(args.output_dir)
    tokenizer.save_pretrained(args.output_dir)

    if args.export_gguf:
        gguf_dir = f"{args.output_dir}_gguf"
        print(f"[EXPORT] Đang xuất GGUF Q4_K_M vào {gguf_dir} để chạy bằng Ollama...")
        model.save_pretrained_gguf(gguf_dir, tokenizer, quantization_method="q4_k_m")
        print(f"[DONE] Hoàn tất! Copy file .gguf cạnh ai_training/Modelfile.ollama và chạy: ollama create deallen-agent -f ai_training/Modelfile.ollama")


if __name__ == "__main__":
    main()
