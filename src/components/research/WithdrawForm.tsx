"use client";

import { useState } from "react";

function formatWithdrawStatus(status: unknown): string {
  if (status === "completed") return "Đã xử lý xong";
  if (status === "pending" || status === "processing") return "Đang xử lý";
  if (status === "not_found") return "Không tìm thấy hồ sơ";
  return "Đang được tiếp nhận";
}

export function WithdrawForm() {
  const [code, setCode] = useState("");
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCheckStatus() {
    setErrorMsg(null);
    setResultMsg(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/research/withdraw?code=${encodeURIComponent(code.trim())}`
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không tra cứu được mã rút lui.");
        return;
      }
      if (!json.data.found) {
        setResultMsg("Chưa có yêu cầu rút dữ liệu nào cho mã này.");
      } else {
        setResultMsg(
          `Trạng thái yêu cầu: ${formatWithdrawStatus(json.data.status)} (tiếp nhận: ${new Date(json.data.requestedAt).toLocaleString("vi-VN")}).`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResultMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/research/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withdrawal_code: code.trim() }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không xử lý được yêu cầu rút dữ liệu.");
        return;
      }
      setResultMsg(json.data.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleWithdraw}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div>
        <label
          htmlFor="withdraw-code"
          className="mb-1.5 block text-sm font-semibold text-slate-800"
        >
          Nhập Mã rút lui của bạn
        </label>
        <input
          id="withdraw-code"
          type="text"
          required
          placeholder="W-XXXX-XXXX"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-base font-bold uppercase tracking-widest text-slate-900"
        />
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMsg}
        </p>
      )}
      {resultMsg && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          {resultMsg}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || !code.trim()}
          onClick={() => void handleCheckStatus()}
          className="w-1/2 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Tra cứu trạng thái
        </button>
        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="w-1/2 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
        >
          Yêu cầu xóa dữ liệu
        </button>
      </div>
    </form>
  );
}
