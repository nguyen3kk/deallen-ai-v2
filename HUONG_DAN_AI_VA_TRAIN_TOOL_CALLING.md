# Hướng dẫn tích hợp AI Agent & Train Model gọi Tool mượt mà cho DealLen (MoMo AI Challenge)

Tài liệu này đi kèm bản nâng cấp **DealLen AI Agent**, giải thích kiến trúc đã gắn vào web, cách cắm thư mục tool Python (`momo_mcp_agent_tools`) của bạn vào Next.js, và lộ trình thực chiến để **train (fine-tune) LLM gọi tool mượt mà, không bịa giá**.

---

## 1. Kiến trúc AI Agent đã gắn vào DealLen

Dự án đã được nâng cấp từ vỏ giao diện tĩnh lên kiến trúc **Full-stack Tool-Calling AI Agent** mà không cần cài thêm thư viện npm nặng:

| Thành phần | Tệp mã nguồn | Vai trò |
| :--- | :--- | :--- |
| **12 Tool nội bộ DealLen** | `src/lib/agent/tools.ts` | `search_products`, `verify_product_variant`, `compare_product_offers`, `compare_tech_specs`, `analyze_price_history`, `optimize_vouchers_and_shipping`, `analyze_seller_trust`, `analyze_product_reviews`, `recommend_best_deal`, `calculate_checkout_total`, `create_price_alert`, `prepare_momo_checkout_preview` |
| **5 Tool MCP Python (đồ công nghệ)** | `python_bridge/deallen_mcp_tools/` | `parse_tech_product_url`, `check_marketplace_api_status`, `estimate_installment_momo_paylater`, `evaluate_tech_warranty_policy`, `score_cross_platform_deal_bundle` |
| **Cầu nối MCP Python** | `src/lib/agent/mcpBridge.ts` + `python_bridge/tool_http_server.py` | Tự động nạp toàn bộ tool từ thư mục Python (`momo_mcp_agent_tools` hoặc `python_bridge/deallen_mcp_tools`) qua HTTP / JSON-RPC 2.0 để Next.js gọi trực tiếp |
| **Agent Orchestrator** | `src/lib/agent/orchestrator.ts` | Chạy vòng lặp **ReAct / Multi-step Tool Calling** chuẩn OpenAI-compatible + **Intent Router** (giới hạn <= 18 tool/lượt khi nối nhiều MCP tool) + **Demo Router fallback** khi chưa có API key |
| **Backend API** | `src/app/api/agent/route.ts` | `GET /api/agent` (xem trạng thái LLM & MCP) và `POST /api/agent` (xử lý hội thoại Agent) |
| **Giao diện AI Copilot** | `src/components/AiAgentDrawer.tsx` + `src/app/page.tsx` | Khung chat trượt tông hồng đồng bộ DealLen, nút hỏi sâu ngay trong bảng so sánh giá, kèm **Tool Call Trace** minh bạch cho ban giám khảo xem |

---

## 2. Cách chạy Web + Gắn thư mục Tool Python của bạn (Windows PowerShell)

### Bước 1: Chạy web DealLen
Mở Terminal (PowerShell) tại thư mục `DealLen_AI`:

```powershell
Copy-Item .env.example .env.local
npm.cmd install
npm.cmd run dev
```

Mở `http://localhost:3000`. Ngay cả khi **chưa điền `AI_API_KEY`**, AI Copilot vẫn chạy ở chế độ **Demo Router** và gọi trực tiếp 5 tool nội bộ để bạn test UI ngay.

### Bước 2: Gắn LLM thật (chọn 1 trong 2 cách)
Mở file `.env.local`:

* **Cách A — Dùng API miễn phí/nhanh để demo ngay (Gemini 2.5 Flash):**
  ```env
  AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
  AI_MODEL=gemini-2.5-flash
  AI_API_KEY=your_gemini_api_key
  ```
* **Cách B — Dùng Model do chính team bạn Fine-tune chạy local bằng Ollama:**
  ```env
  AI_BASE_URL=http://127.0.0.1:11434/v1
  AI_MODEL=deallen-agent
  AI_API_KEY=ollama
  ```

### Bước 3: Cắm thư mục Tool Python (`deallen_mcp_tools` hoặc `momo_mcp_agent_tools`) vào web
Mở thêm 1 cửa sổ PowerShell thứ hai, trỏ `--tools-dir` tới thư mục tool Python:

```powershell
# Chạy bộ tool đồ công nghệ & so sánh giá đa sàn dựng sẵn của DealLen:
py python_bridge/tool_http_server.py --tools-dir python_bridge/deallen_mcp_tools --port 8001

# Hoặc trỏ tới thư mục momo_mcp_agent_tools (có thể lọc --role shopping):
py python_bridge/tool_http_server.py --tools-dir ..\momo_mcp_agent_tools --role shopping --port 8001
```

Script không cần `pip install` bất kỳ thư viện nào (thuần Python stdlib). Khi chạy xong, DealLen sẽ tự nhận thêm toàn bộ tool từ thư mục Python của bạn và hiển thị badge **`MCP Python: +N tool`** ngay trên thanh trạng thái của AI Copilot.

---

## 3. Lộ trình Train (Fine-tune) AI để gọi Tool mượt mà

Thực tế khi làm AI Agent, gọi tool mượt hay không quyết định **70% ở chất lượng dữ liệu & thiết kế schema**, **30% ở kỹ thuật fine-tune**. Dưới đây là quy trình 4 bước chuẩn công nghiệp đã được đóng gói sẵn trong thư mục `ai_training/`.

### Bước 1: Chuẩn hóa Tool Schema trước khi train (Bí quyết giảm 50% lỗi gọi sai)
* **Mỗi tool chỉ làm 1 việc rõ ràng**: Tên hàm dạng `động_từ_danh_từ` (`compare_product_offers`, `analyze_seller_trust`), tránh 2 tool có mô tả chồng chéo nhau.
* **Khóa giá trị bằng `enum`**: Với tham số hữu hạn (`priority: ["savings", "signal", "balanced"]`, `category`), luôn dùng `enum` để model không tự bịa chuỗi lạ.
* **Không nhồi quá 15–20 tool cùng lúc vào 1 lượt gọi**: Nếu thư mục `momo_mcp_agent_tools` có 63 tool cho 5 vai trò (Mua sắm, Thanh toán, Bán hàng, Tài chính, Cá nhân), hãy dùng 1 bước **Intent Router** (hoặc embedding retrieval) để chỉ nạp 5–10 tool thuộc đúng vai trò vào prompt mỗi lượt.

### Bước 2: Xây dựng Dataset 6 nhóm tình huống (300 – 1.000 mẫu là đủ sắc)
Chạy script mẫu có sẵn để tạo khung dữ liệu chuẩn OpenAI / Qwen2.5 Tool-Calling:

```powershell
py ai_training/generate_dataset.py
```

Khi mở rộng dataset (dùng teacher model như Gemini 2.5 Pro hoặc GPT-4o sinh thêm biến thể rồi lọc tay), bắt buộc phải cân bằng đủ **6 nhóm mẫu** sau:

| Nhóm mẫu | Tỉ lệ gợi ý | Mục đích huấn luyện |
| :--- | :---: | :--- |
| **1. Single-tool tiếng Việt tự nhiên** | 35% | Xử lý tiếng lóng, không dấu, viết tắt (`350k`, `1tr2`, `tai nghe k day`) sang đúng JSON schema |
| **2. Multi-step Chaining** | 20% | Dạy model gọi chuỗi 2–3 tool (vd: `search_products` → `compare_product_offers` → `analyze_seller_trust`) rồi mới tổng hợp |
| **3. Negative / No-Tool** | 15% | Chào hỏi, cảm ơn, hỏi chính sách chung → **trả lời thẳng, KHÔNG gọi tool bừa** |
| **4. Clarification (Mơ hồ)** | 10% | Khi thiếu tên sản phẩm hoặc tham số bắt buộc → **hỏi lại người dùng, KHÔNG tự bịa tham số** |
| **5. Hard-Negative (Lệch biến thể)** | 10% | Hỏi cáp 2m khi chỉ có 1m, sạc 65W khi chỉ có 20W → **cảnh báo lệch thông số, không so nhầm** |
| **6. High-Risk Confirmation** | 10% | Tool thanh toán/chuyển tiền MoMo trả `requires_confirmation: true` → **dừng lại xin xác nhận trước khi thực thi** |

### Bước 3: Fine-tune QLoRA miễn phí trên Google Colab (T4 15GB VRAM)
Chọn base model hỗ trợ tiếng Việt + Function Calling rất mạnh trong phân khúc 7B: **`unsloth/Qwen2.5-7B-Instruct-bnb-4bit`** (hoặc `Qwen2.5-3B-Instruct-bnb-4bit` nếu cần tốc độ siêu nhanh trên laptop).

Trên Google Colab (Runtime -> Change runtime type -> **T4 GPU**):

```bash
pip install unsloth trl datasets accelerate bitsandbytes
python ai_training/train_lora_unsloth.py \
  --train-file ai_training/dataset/train.jsonl \
  --model unsloth/Qwen2.5-7B-Instruct-bnb-4bit \
  --epochs 3 \
  --lora-r 16 \
  --export-gguf
```

**Điểm kỹ thuật then chốt đã cài sẵn trong `train_lora_unsloth.py`:**
* Dùng `tokenizer.apply_chat_template(messages, tools=tools)` để khớp chuẩn token `<tool_call>` gốc của Qwen2.5.
* Bật **`train_on_responses_only`** (`response_part="<|im_start|>assistant\n"`) để **chỉ tính loss trên phần Assistant gọi tool và trả lời**, không học vẹt system prompt hay JSON kết quả trả về từ tool.
* Để `temperature = 0.1 - 0.2` khi suy luận (inference) nhằm giảm tối đa lỗi cú pháp JSON.

### Bước 4: Đưa model đã train vào DealLen & Chấm điểm ăn điểm Ban Giám Khảo
1. Tải file `.gguf` (`q4_k_m`) vừa xuất từ Colab về máy, đặt cạnh `ai_training/Modelfile.ollama` và chạy:
   ```powershell
   ollama create deallen-agent -f ai_training/Modelfile.ollama
   ```
2. Chạy benchmark tự động để lấy số liệu **Base Model vs Fine-tuned Model** đưa vào slide dự thi MoMo AI Challenge:
   ```powershell
   $env:AI_BASE_URL='http://127.0.0.1:11434/v1'
   $env:AI_MODEL='deallen-agent'
   py ai_training/eval_tool_calling.py
   ```

Script sẽ in rõ 4 chỉ số thuyết phục giám khảo: **Tool Selection Accuracy**, **Valid JSON Arguments**, **No-Tool Precision**, và **Average Latency (ms)**.
