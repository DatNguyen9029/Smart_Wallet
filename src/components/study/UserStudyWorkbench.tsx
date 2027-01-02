"use client";

import { useRef, useState } from "react";
import {
  formatVnd,
  formatVndInput,
  formatVndNumber,
  parseVndInput,
} from "@/lib/format/currency";
import { addDaysToIsoDate } from "@/lib/rules/date-normalizer";
import { UTF8_BOM, formatCsvCell } from "@/lib/rules/csv-exporter";
import {
  STUDY_SCENARIOS,
  STUDY_USER_ASSIGNMENTS,
  evaluateTrialAccuracy,
  getMethodOrderForGroup,
  type StudyMethod,
  type StudyTaskId,
  type StudyUserCode,
} from "@/lib/study/scenarios";

interface StudyTrialLog {
  userCode: StudyUserCode;
  orderGroup: "AB" | "BA";
  taskId: StudyTaskId;
  method: StudyMethod;
  completionTimeMs: number;
  actionCount: number;
  aiWaitMs: number;
  editCount: number;
  techErrorCount: number;
  fieldAccuracy: boolean;
}

interface UserStudyWorkbenchProps {
  todayVn: string;
  categories: Array<{ id: string; name: string; type: "expense" | "income" }>;
}

const LIKERT_QUESTIONS = [
  ["q1", "Chức năng nhập giọng nói dễ hiểu và dễ thao tác trên điện thoại."],
  ["q2", "Nhập bằng giọng nói nhanh và ít thao tác hơn nhập tay."],
  ["q3", "Bản nháp kiểm tra/sửa trước khi lưu giúp tôi yên tâm khi dùng AI."],
  ["q4", "Khi AI nhận dạng chưa đúng, chỉnh sửa trên bản nháp rất thuận tiện."],
  ["q5", "Tôi sẵn sàng dùng nhập giọng nói trong ghi chép hằng ngày."],
] as const;

function findFallbackStudyCategoryId(
  categories: Array<{ id: string; name: string; type: "expense" | "income" }>,
  txType: "expense" | "income"
): string {
  const typed = categories.filter((c) => c.type === txType);
  const targetName = txType === "expense" ? "chi khác" : "thu khác";
  const other = typed.find((c) => c.name.trim().toLowerCase() === targetName);
  return other?.id ?? typed[0]?.id ?? "";
}

export function UserStudyWorkbench({
  todayVn,
  categories,
}: UserStudyWorkbenchProps) {
  const [userCode, setUserCode] = useState<StudyUserCode>("U-01");
  const [phase, setPhase] = useState<"setup" | "running" | "survey" | "done">(
    "setup"
  );
  const [blockIndex, setBlockIndex] = useState<0 | 1>(0);
  const [taskIndex, setTaskIndex] = useState(0);
  const [taskStarted, setTaskStarted] = useState(false);

  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState(
    findFallbackStudyCategoryId(categories, "expense")
  );
  const [dateVal, setDateVal] = useState(todayVn);
  const [voiceText, setVoiceText] = useState("");
  const [aiWaitMs, setAiWaitMs] = useState(0);
  const [editCount, setEditCount] = useState(0);
  const [techErrorCount, setTechErrorCount] = useState(0);
  const [actionCount, setActionCount] = useState(0);
  const [busyAi, setBusyAi] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [trials, setTrials] = useState<StudyTrialLog[]>([]);

  const [likert, setLikert] = useState<Record<string, number>>({
    q1: 4,
    q2: 4,
    q3: 5,
    q4: 4,
    q5: 4,
  });
  const [openPositive, setOpenPositive] = useState("");
  const [openImprove, setOpenImprove] = useState("");

  const startMsRef = useRef(0);

  const orderGroup = STUDY_USER_ASSIGNMENTS[userCode];
  const methodOrder = getMethodOrderForGroup(orderGroup);
  const currentMethod = methodOrder[blockIndex];
  const currentScenario = STUDY_SCENARIOS[taskIndex];

  function bumpAction() {
    setActionCount((c) => c + 1);
  }

  function resetTaskFields() {
    setTaskStarted(false);
    setTxType("expense");
    setAmount("");
    setCategoryId(findFallbackStudyCategoryId(categories, "expense"));
    setDateVal(todayVn);
    setVoiceText("");
    setAiWaitMs(0);
    setEditCount(0);
    setTechErrorCount(0);
    setActionCount(0);
    setStatusMsg(null);
  }

  function handleStartTask() {
    startMsRef.current = Date.now();
    setTaskStarted(true);
    setActionCount(1);
    setStatusMsg(null);
  }

  async function handleRunAiFromText() {
    if (!voiceText.trim()) return;
    bumpAction();
    setBusyAi(true);
    setStatusMsg(null);
    const t0 = Date.now();
    try {
      const res = await fetch("/api/ai/parse-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: voiceText.trim(),
          request_id: crypto.randomUUID(),
          captured_at: new Date().toISOString(),
        }),
      });
      const wait = Date.now() - t0;
      setAiWaitMs((prev) => prev + wait);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setTechErrorCount((c) => c + 1);
        setStatusMsg(
          json?.error?.message ??
            "Chưa phân tích được, bạn hãy thử lại hoặc nhập tay."
        );
        return;
      }
      const d = json.data.draft;
      const nextType =
        d.transactionType === "income" || d.transactionType === "expense"
          ? d.transactionType
          : txType;
      setTxType(nextType);
      if (d.amountVnd) setAmount(formatVndNumber(d.amountVnd));
      if (d.categoryId) {
        setCategoryId(d.categoryId);
      } else {
        setCategoryId(findFallbackStudyCategoryId(categories, nextType));
      }
      if (d.transactionDate) setDateVal(d.transactionDate);
      setStatusMsg("Đã tạo bản nháp AI — hãy kiểm tra và bấm Xác nhận lưu.");
    } catch {
      setTechErrorCount((c) => c + 1);
      setStatusMsg("Mất kết nối khi phân tích. Vui lòng thử lại.");
    } finally {
      setBusyAi(false);
    }
  }

  async function handleCompleteTask() {
    const completionTimeMs = Date.now() - startMsRef.current;
    const totalActions = actionCount + 1;
    const amt = parseVndInput(amount) ?? 0;
    const catName =
      categories.find((c) => c.id === categoryId)?.name ?? "Không rõ";

    const accurate = evaluateTrialAccuracy(
      currentScenario,
      {
        transactionType: txType,
        amountVnd: amt,
        categoryName: catName,
        transactionDate: dateVal || null,
      },
      todayVn
    );

    const log: StudyTrialLog = {
      userCode,
      orderGroup,
      taskId: currentScenario.taskId,
      method: currentMethod,
      completionTimeMs,
      actionCount: totalActions,
      aiWaitMs,
      editCount,
      techErrorCount,
      fieldAccuracy: accurate,
    };

    setTrials((prev) => [...prev, log]);

    // Ghi log lên server (fail-safe: vẫn export được CSV cục bộ nếu migration 0004 chưa chạy)
    await fetch("/api/study/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "trial",
        user_code: log.userCode,
        order_group: log.orderGroup,
        task_id: log.taskId,
        method: log.method,
        completion_time_ms: log.completionTimeMs,
        action_count: log.actionCount,
        ai_wait_ms: log.aiWaitMs,
        edit_count: log.editCount,
        tech_error_count: log.techErrorCount,
        field_accuracy: log.fieldAccuracy,
        device_info: navigator.userAgent.slice(0, 180),
      }),
    }).catch(() => {});

    resetTaskFields();

    if (taskIndex + 1 < STUDY_SCENARIOS.length) {
      setTaskIndex((i) => i + 1);
    } else if (blockIndex === 0) {
      setBlockIndex(1);
      setTaskIndex(0);
    } else {
      setPhase("survey");
    }
  }

  async function handleSubmitSurvey(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/study/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "survey",
        user_code: userCode,
        order_group: orderGroup,
        q1: likert.q1,
        q2: likert.q2,
        q3: likert.q3,
        q4: likert.q4,
        q5: likert.q5,
        open_positive: openPositive.trim(),
        open_improve: openImprove.trim(),
      }),
    }).catch(() => {});
    setPhase("done");
  }

  function downloadStudyCsv() {
    const header = [
      "user_code",
      "order_group",
      "task_id",
      "method",
      "completion_time_ms",
      "action_count",
      "ai_wait_ms",
      "edit_count",
      "tech_error_count",
      "field_accuracy",
    ]
      .map(formatCsvCell)
      .join(",");
    const lines = trials.map((t) =>
      [
        t.userCode,
        t.orderGroup,
        t.taskId,
        t.method,
        t.completionTimeMs,
        t.actionCount,
        t.aiWaitMs,
        t.editCount,
        t.techErrorCount,
        t.fieldAccuracy ? 1 : 0,
      ]
        .map(formatCsvCell)
        .join(",")
    );
    const blob = new Blob([`${UTF8_BOM}${[header, ...lines].join("\r\n")}\r\n`], {
      type: "text/csv; charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `khao-sat-${userCode}-${orderGroup}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const manualTrials = trials.filter((t) => t.method === "manual");
  const voiceTrials = trials.filter((t) => t.method === "voice");
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-ink-soft">Phiên khảo sát</p>
        <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
          Khảo sát trải nghiệm sử dụng
        </h1>
        <p className="mt-0.5 text-xs text-ink-soft">
          So sánh nhập tay và nhập bằng AI qua thời gian, số thao tác và mức độ
          hài lòng.
        </p>
      </div>

      {phase === "setup" && (
        <section className="paper-card space-y-4 p-5">
          <div>
            <label
              htmlFor="study-user-code"
              className="mb-1 block text-xs font-semibold text-ink-soft"
            >
              Chọn mã người tham gia
            </label>
            <select
              id="study-user-code"
              value={userCode}
              onChange={(e) => setUserCode(e.target.value as StudyUserCode)}
              className="field-paper px-3 py-2 text-sm font-semibold"
            >
              {(Object.keys(STUDY_USER_ASSIGNMENTS) as StudyUserCode[]).map(
                (code) => (
                  <option key={code} value={code}>
                    {code} —{" "}
                    {STUDY_USER_ASSIGNMENTS[code] === "AB"
                      ? "Nhập tay → Giọng nói AI"
                      : "Giọng nói AI → Nhập tay"}
                  </option>
                )
              )}
            </select>
          </div>
          <p className="rounded-xl bg-teal-50 p-3 text-xs text-moss-deep">
            Thứ tự của <strong>{userCode}</strong>:{" "}
            <strong>
              {methodOrder[0] === "manual" ? "Nhập tay" : "Giọng nói AI"}
            </strong>{" "}
            →{" "}
            <strong>
              {methodOrder[1] === "manual" ? "Nhập tay" : "Giọng nói AI"}
            </strong>{" "}
            (mỗi phần 5 tình huống).
          </p>
          <button
            type="button"
            onClick={() => {
              setTrials([]);
              setBlockIndex(0);
              setTaskIndex(0);
              resetTaskFields();
              setPhase("running");
            }}
            className="w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper hover:bg-moss-deep"
          >
            Bắt đầu phiên khảo sát
          </button>
        </section>
      )}

      {phase === "running" && (
        <section className="paper-card space-y-4 p-5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-moss">
              Khối {blockIndex + 1}/2 ·{" "}
              {currentMethod === "manual" ? "NHẬP TAY" : "AI (BẢN NHÁP)"}
            </span>
            <span className="text-ink-soft">Thẻ {taskIndex + 1}/5</span>
          </div>

          <div className="paper-inset rounded-2xl p-3.5 text-sm">
            <p className="font-bold text-ink">{currentScenario.summary}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
              <li>
                Loại:{" "}
                <strong>
                  {currentScenario.transactionType === "income" ? "Thu" : "Chi"}
                </strong>{" "}
                · Số tiền:{" "}
                <strong>
                  {formatVnd(currentScenario.amountVnd)}
                </strong>
              </li>
              <li>
                Ngày:{" "}
                <strong>
                  {currentScenario.dateLabel} (
                  {addDaysToIsoDate(todayVn, currentScenario.dateOffsetDays)})
                </strong>{" "}
                · Danh mục: <strong>{currentScenario.categoryName}</strong>
              </li>
            </ul>
          </div>

          {!taskStarted ? (
            <button
              type="button"
              onClick={handleStartTask}
              className="w-full rounded-xl bg-moss py-3 text-sm font-bold text-paper hover:bg-moss-deep"
            >
              Bắt đầu bấm giờ
            </button>
          ) : (
            <div className="space-y-3">
              {currentMethod === "voice" && (
                <div className="space-y-2 rounded-xl border border-moss/20 bg-teal-50/60 p-3">
                  <p className="text-xs font-semibold text-moss-deep">
                    Nhập câu nói tiếng Việt mô phỏng giọng nói:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={voiceText}
                      onChange={(e) => setVoiceText(e.target.value)}
                      placeholder="Diễn đạt tự nhiên giao dịch trên..."
                      className="field-paper px-3 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      disabled={busyAi}
                      onClick={() => void handleRunAiFromText()}
                      className="shrink-0 rounded-lg bg-moss px-3 py-1.5 text-xs font-semibold text-paper"
                    >
                      {busyAi ? "..." : "Phân tích"}
                    </button>
                  </div>
                </div>
              )}

              {statusMsg && (
                <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                  {statusMsg}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={txType}
                  onChange={(e) => {
                    const nextType =
                      e.target.value === "income" ? "income" : "expense";
                    if (nextType === txType) return;
                    setTxType(nextType);
                    const validForType = categories.some(
                      (c) => c.id === categoryId && c.type === nextType
                    );
                    if (!validForType) {
                      setCategoryId(
                        findFallbackStudyCategoryId(categories, nextType)
                      );
                    }
                    bumpAction();
                    if (currentMethod === "voice") setEditCount((c) => c + 1);
                  }}
                  className="field-paper px-2.5 py-2 text-sm"
                >
                  <option value="expense">Chi tiêu</option>
                  <option value="income">Thu nhập</option>
                </select>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ví dụ: 50.000"
                    value={amount}
                    onChange={(e) => setAmount(formatVndInput(e.target.value))}
                    onBlur={() => {
                      bumpAction();
                      if (currentMethod === "voice") setEditCount((c) => c + 1);
                    }}
                    className="field-paper py-2 pr-12 pl-2.5 text-sm tabular-nums"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-ink-soft">
                    đ
                  </span>
                </div>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    bumpAction();
                    if (currentMethod === "voice") setEditCount((c) => c + 1);
                  }}
                  className="field-paper px-2.5 py-2 text-sm"
                >
                  {categories
                    .filter((c) => c.type === txType)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <input
                  type="date"
                  value={dateVal}
                  onChange={(e) => {
                    setDateVal(e.target.value);
                    bumpAction();
                    if (currentMethod === "voice") setEditCount((c) => c + 1);
                  }}
                  className="field-paper px-2.5 py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleCompleteTask()}
                className="w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
              >
                Xác nhận lưu &amp; qua thẻ tiếp theo
              </button>
            </div>
          )}
        </section>
      )}

      {phase === "survey" && (
        <form
          onSubmit={handleSubmitSurvey}
          className="paper-card space-y-4 p-5"
        >
          <h2 className="font-display text-lg font-semibold text-ink">
            Mức độ hài lòng (1 = Không đồng ý → 5 = Rất đồng ý)
          </h2>
          {LIKERT_QUESTIONS.map(([key, qText]) => (
            <div key={key} className="space-y-1.5">
              <p className="text-xs font-medium text-ink">
                <strong>{key.toUpperCase()}:</strong> {qText}
              </p>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setLikert((p) => ({ ...p, [key]: val }))}
                    className={`h-8 w-8 rounded-full border text-xs font-bold ${
                      likert[key] === val
                        ? "border-moss bg-moss text-paper"
                        : "border-line bg-card text-ink-soft"
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <textarea
            rows={2}
            placeholder="O1: Điểm hài lòng nhất..."
            value={openPositive}
            onChange={(e) => setOpenPositive(e.target.value)}
            className="field-paper px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            placeholder="O2: Điểm cần cải thiện nhất..."
            value={openImprove}
            onChange={(e) => setOpenImprove(e.target.value)}
            className="field-paper px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper hover:bg-moss-deep"
          >
            Hoàn tất &amp; xem tổng hợp
          </button>
        </form>
      )}

      {phase === "done" && (
        <section className="paper-card space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold text-moss">
            Hoàn tất phiên khảo sát {userCode}
          </h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="paper-inset rounded-xl p-3">
              <p className="font-semibold text-ink-soft">Nhập tay TB</p>
              <p className="mt-1 font-bold">
                {(avg(manualTrials.map((t) => t.completionTimeMs)) / 1000).toFixed(1)}s ·{" "}
                {avg(manualTrials.map((t) => t.actionCount))} thao tác
              </p>
            </div>
            <div className="paper-inset rounded-xl p-3">
              <p className="font-semibold text-ink-soft">AI TB</p>
              <p className="mt-1 font-bold">
                {(avg(voiceTrials.map((t) => t.completionTimeMs)) / 1000).toFixed(1)}s ·{" "}
                {avg(voiceTrials.map((t) => t.actionCount))} thao tác
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadStudyCsv}
            className="w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper hover:bg-moss-deep"
          >
            Tải kết quả (CSV)
          </button>
        </section>
      )}
    </div>
  );
}
