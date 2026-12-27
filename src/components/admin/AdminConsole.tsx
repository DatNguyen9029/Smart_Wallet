"use client";

import { useCallback, useEffect, useState } from "react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategoryIconPicker } from "@/components/categories/CategoryIconPicker";
import {
  resolveCategoryIconKey,
  suggestCategoryIconFromName,
  type CategoryIconKey,
} from "@/lib/categories/icon-catalog";

interface AdminUser {
  id: string;
  email: string;
  role: "user" | "admin";
  emailConfirmed: boolean;
  createdAt: string;
}

interface DefaultCategory {
  id: string;
  name: string;
  type: "expense" | "income";
  icon?: string | null;
}

interface DefaultMapping {
  id: string;
  match_type: "merchant" | "keyword";
  pattern: string;
  category_id: string;
  category_name: string;
}

interface AiLogRow {
  id: string;
  request_id: string;
  input_mode: string;
  stt_model: string | null;
  llm_model: string | null;
  pipeline_status: string;
  outcome: string | null;
  reason_code: string | null;
  error_code: string | null;
  mapping_conflict: boolean;
  category_source: string | null;
  edited_fields: string[];
  total_latency_ms: number;
  created_at: string;
}

interface AiLogStats {
  total: number;
  failedCount: number;
  conflictCount: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
}

export function AdminConsole() {
  const [tab, setTab] = useState<"users" | "categories" | "mappings" | "logs">(
    "logs"
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<DefaultCategory[]>([]);
  const [mappings, setMappings] = useState<DefaultMapping[]>([]);
  const [conflicts, setConflicts] = useState<
    Array<{ id: string; request_id: string; created_at: string; edited_fields: string[] }>
  >([]);
  const [logs, setLogs] = useState<AiLogRow[]>([]);
  const [stats, setStats] = useState<AiLogStats>({
    total: 0,
    failedCount: 0,
    conflictCount: 0,
    p50LatencyMs: 0,
    p95LatencyMs: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Forms
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newRole, setNewRole] = useState<"user" | "admin">("user");

  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"expense" | "income">("expense");
  const [newCatIcon, setNewCatIcon] = useState<CategoryIconKey>("tag");

  const [newMapType, setNewMapType] = useState<"merchant" | "keyword">(
    "merchant"
  );
  const [newMapPattern, setNewMapPattern] = useState("");
  const [newMapCatId, setNewMapCatId] = useState("");

  const loadAll = useCallback(async () => {
    const [uRes, cRes, mRes, lRes] = await Promise.all([
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/categories").then((r) => r.json()),
      fetch("/api/admin/mappings").then((r) => r.json()),
      fetch("/api/admin/ai-logs").then((r) => r.json()),
    ]);
    if (uRes?.ok) setUsers(uRes.data.users ?? []);
    if (cRes?.ok) {
      const list = (cRes.data.categories ?? []) as DefaultCategory[];
      setCategories(list);
      if (list.length > 0 && !newMapCatId) setNewMapCatId(list[0].id);
    }
    if (mRes?.ok) {
      setMappings(mRes.data.mappings ?? []);
      setConflicts(mRes.data.conflicts ?? []);
    }
    if (lRes?.ok) {
      setLogs(lRes.data.logs ?? []);
      setStats(lRes.data.stats);
    }
  }, [newMapCatId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/categories").then((r) => r.json()),
      fetch("/api/admin/mappings").then((r) => r.json()),
      fetch("/api/admin/ai-logs").then((r) => r.json()),
    ])
      .then(([uRes, cRes, mRes, lRes]) => {
        if (cancelled) return;
        if (uRes?.ok) setUsers(uRes.data.users ?? []);
        if (cRes?.ok) {
          const list = (cRes.data.categories ?? []) as DefaultCategory[];
          setCategories(list);
          if (list.length > 0) setNewMapCatId(list[0].id);
        }
        if (mRes?.ok) {
          setMappings(mRes.data.mappings ?? []);
          setConflicts(mRes.data.conflicts ?? []);
        }
        if (lRes?.ok) {
          setLogs(lRes.data.logs ?? []);
          setStats(lRes.data.stats);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Không tải được dữ liệu quản trị.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newEmail.trim(),
        password: newPass,
        role: newRole,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không tạo được tài khoản.");
      return;
    }
    setNewEmail("");
    setNewPass("");
    setInfoMsg("Đã tạo tài khoản (email_confirm: true).");
    await loadAll();
  }

  async function handleToggleRole(u: AdminUser) {
    setErrorMsg(null);
    setInfoMsg(null);
    const nextRole = u.role === "admin" ? "user" : "admin";
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: u.id, role: nextRole }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không cập nhật được vai trò.");
      return;
    }
    setInfoMsg(`Đã cập nhật vai trò ${u.email} -> ${nextRole}.`);
    await loadAll();
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        type: newCatType,
        icon: newCatIcon,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không thêm được danh mục mặc định.");
      return;
    }
    setNewCatName("");
    setNewCatIcon("tag");
    setInfoMsg(
      json.data?.iconPersisted === false
        ? "Đã thêm danh mục mặc định (chạy migration 0005 để lưu icon vĩnh viễn)."
        : "Đã thêm danh mục mặc định kèm biểu tượng."
    );
    await loadAll();
  }

  async function handleCreateMapping(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/admin/mappings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        match_type: newMapType,
        pattern: newMapPattern.trim(),
        category_id: newMapCatId,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không thêm được mapping mặc định.");
      return;
    }
    setNewMapPattern("");
    await loadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ["logs", `Nhật ký AI (${stats.total})`],
            ["users", `Người dùng (${users.length})`],
            ["categories", `Danh mục mặc định (${categories.length})`],
            ["mappings", `Mapping & Xung đột (${mappings.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              tab === key
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMsg}
        </p>
      )}
      {infoMsg && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {infoMsg}
        </p>
      )}

      {tab === "logs" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">Tổng lượt</p>
              <p className="text-lg font-bold">{stats.total}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">Lỗi kỹ thuật</p>
              <p className="text-lg font-bold text-rose-700">
                {stats.failedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">Xung đột map</p>
              <p className="text-lg font-bold text-amber-700">
                {stats.conflictCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">Latency p50</p>
              <p className="text-lg font-bold">{stats.p50LatencyMs} ms</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">Latency p95</p>
              <p className="text-lg font-bold">{stats.p95LatencyMs} ms</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Thời gian</th>
                  <th className="px-3 py-2">Mode</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2">Reason / Error</th>
                  <th className="px-3 py-2">Nguồn DM</th>
                  <th className="px-3 py-2">Đã sửa</th>
                  <th className="px-3 py-2">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                      {new Date(l.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-3 py-2">{l.input_mode}</td>
                    <td className="px-3 py-2 font-medium">
                      {l.pipeline_status}
                    </td>
                    <td className="px-3 py-2">
                      {l.error_code ?? l.reason_code ?? "-"}
                    </td>
                    <td className="px-3 py-2">{l.category_source ?? "-"}</td>
                    <td className="px-3 py-2">
                      {l.edited_fields?.length
                        ? l.edited_fields.join(", ")
                        : "-"}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {l.total_latency_ms} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateUser}
            className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input
              type="email"
              required
              placeholder="email@demo.local"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Mật khẩu (>=6 ký tự)"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newRole}
              onChange={(e) =>
                setNewRole(e.target.value === "admin" ? "admin" : "user")
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Tạo tài khoản
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Vai trò</th>
                  <th className="px-4 py-2">Xác nhận</th>
                  <th className="px-4 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2 font-medium">{u.email}</td>
                    <td className="px-4 py-2">{u.role}</td>
                    <td className="px-4 py-2">
                      {u.emailConfirmed ? "Đã xác nhận" : "Chưa"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleRole(u)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                      >
                        Đổi sang {u.role === "admin" ? "user" : "admin"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "categories" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateCategory}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                placeholder="Tên danh mục mặc định"
                value={newCatName}
                onChange={(e) => {
                  setNewCatName(e.target.value);
                  setNewCatIcon(
                    suggestCategoryIconFromName(e.target.value, newCatType)
                  );
                }}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newCatType}
                onChange={(e) => {
                  const nextType =
                    e.target.value === "income" ? "income" : "expense";
                  setNewCatType(nextType);
                  setNewCatIcon(suggestCategoryIconFromName(newCatName, nextType));
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="expense">expense</option>
                <option value="income">income</option>
              </select>
              <button
                type="submit"
                className="t-press rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                Thêm mặc định
              </button>
            </div>
            <CategoryIconPicker
              value={newCatIcon}
              onChange={setNewCatIcon}
              categoryName={newCatName}
              categoryType={newCatType}
            />
          </form>

          <ul className="grid gap-2 sm:grid-cols-3">
            {categories.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm shadow-xs"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <CategoryIconBadge
                    icon={resolveCategoryIconKey(c.icon, c.name, c.type)}
                    categoryName={c.name}
                    categoryType={c.type}
                    size="sm"
                  />
                  <span className="truncate font-semibold text-slate-900">
                    {c.name}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    c.type === "income"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {c.type}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "mappings" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateMapping}
            className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <select
              value={newMapType}
              onChange={(e) =>
                setNewMapType(
                  e.target.value === "keyword" ? "keyword" : "merchant"
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="merchant">merchant</option>
              <option value="keyword">keyword</option>
            </select>
            <input
              type="text"
              required
              placeholder="Từ khóa / Thương hiệu"
              value={newMapPattern}
              onChange={(e) => setNewMapPattern(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newMapCatId}
              onChange={(e) => setNewMapCatId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Thêm quy tắc
            </button>
          </form>

          {conflicts.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>Ca phát sinh cờ xung đột gần đây ({conflicts.length}):</strong>{" "}
              {conflicts
                .slice(0, 5)
                .map((c) => c.request_id.slice(0, 8))
                .join(", ")}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {mappings.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <span>
                  <strong className="uppercase text-slate-500">
                    {m.match_type}
                  </strong>{" "}
                  <span className="font-semibold text-slate-900">
                    {m.pattern}
                  </span>{" "}
                  → <span className="text-teal-800">{m.category_name}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
