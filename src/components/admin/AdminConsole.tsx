"use client";

import { useCallback, useEffect, useState } from "react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategoryIconPicker } from "@/components/categories/CategoryIconPicker";
import {
  resolveCategoryIconKey,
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
  const [submitting, setSubmitting] = useState(false);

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
    const controller = new AbortController();
    Promise.all([
      fetch("/api/admin/users", { signal: controller.signal }).then((r) =>
        r.json()
      ),
      fetch("/api/admin/categories", { signal: controller.signal }).then((r) =>
        r.json()
      ),
      fetch("/api/admin/mappings", { signal: controller.signal }).then((r) =>
        r.json()
      ),
      fetch("/api/admin/ai-logs", { signal: controller.signal }).then((r) =>
        r.json()
      ),
    ])
      .then(([uRes, cRes, mRes, lRes]) => {
        if (controller.signal.aborted) return;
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
      .catch((err) => {
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setErrorMsg("Không tải được dữ liệu quản trị.");
      });
    return () => {
      controller.abort();
    };
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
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
    } catch {
      setErrorMsg("Mất kết nối khi tạo tài khoản.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleRole(u: AdminUser) {
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const nextRole = u.role === "admin" ? "user" : "admin";
    try {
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
    } catch {
      setErrorMsg("Mất kết nối khi cập nhật vai trò.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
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
    } catch {
      setErrorMsg("Mất kết nối khi thêm danh mục mặc định.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateMapping(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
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
    } catch {
      setErrorMsg("Mất kết nối khi thêm mapping mặc định.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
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
                ? "bg-moss text-paper"
                : "border border-line bg-card text-ink-soft hover:bg-paper-deep"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </p>
      )}
      {infoMsg && (
        <p className="rounded-xl border border-moss/25 bg-teal-50 p-3 text-sm text-moss-deep">
          {infoMsg}
        </p>
      )}

      {tab === "logs" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="paper-card p-3">
              <p className="text-xs font-medium text-ink-soft">Tổng lượt</p>
              <p className="font-display mt-0.5 text-xl font-semibold text-ink">{stats.total}</p>
            </div>
            <div className="paper-card p-3">
              <p className="text-xs font-medium text-ink-soft">Lỗi kỹ thuật</p>
              <p className="font-display mt-0.5 text-xl font-semibold text-rose-700">
                {stats.failedCount}
              </p>
            </div>
            <div className="paper-card p-3">
              <p className="text-xs font-medium text-ink-soft">Xung đột mapping</p>
              <p className="font-display mt-0.5 text-xl font-semibold text-amber-700">
                {stats.conflictCount}
              </p>
            </div>
            <div className="paper-card p-3">
              <p className="text-xs font-medium text-ink-soft">Độ trễ p50</p>
              <p className="font-display mt-0.5 text-xl font-semibold text-ink">{stats.p50LatencyMs} ms</p>
            </div>
            <div className="paper-card p-3">
              <p className="text-xs font-medium text-ink-soft">Độ trễ p95</p>
              <p className="font-display mt-0.5 text-xl font-semibold text-ink">{stats.p95LatencyMs} ms</p>
            </div>
          </div>

          <div className="paper-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-paper-deep/50 text-ink-soft">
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
              <tbody className="divide-y divide-line/70">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-ink-soft">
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
            className="paper-card grid gap-2 p-4 sm:grid-cols-4"
          >
            <input
              type="email"
              required
              placeholder="email@demo.local"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="field-paper px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Mật khẩu (>=6 ký tự)"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="field-paper px-3 py-2 text-sm"
            />
            <select
              value={newRole}
              onChange={(e) =>
                setNewRole(e.target.value === "admin" ? "admin" : "user")
              }
              className="field-paper px-3 py-2 text-sm"
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
            <button
              type="submit"
              className="t-press rounded-xl bg-moss px-4 py-2 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
            >
              Tạo tài khoản
            </button>
          </form>

          <div className="paper-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper-deep/50 text-xs text-ink-soft">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Vai trò</th>
                  <th className="px-4 py-2">Xác nhận</th>
                  <th className="px-4 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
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
                        className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium hover:bg-paper-deep"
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
            className="paper-card space-y-3 p-4"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                placeholder="Tên danh mục mặc định"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="field-paper flex-1 px-3 py-2 text-sm"
              />
              <select
                value={newCatType}
                onChange={(e) =>
                  setNewCatType(e.target.value === "income" ? "income" : "expense")
                }
                className="field-paper px-3 py-2 text-sm"
              >
                <option value="expense">expense</option>
                <option value="income">income</option>
              </select>
              <button
                type="submit"
                className="t-press rounded-xl bg-moss px-4 py-2 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
              >
                Thêm mặc định
              </button>
            </div>
            <CategoryIconPicker
              value={newCatIcon}
              onChange={setNewCatIcon}
              categoryName={newCatName}
              categoryType={newCatType}
              showSuggest={false}
            />
          </form>

          <ul className="grid gap-2 sm:grid-cols-3">
            {categories.map((c) => (
              <li
                key={c.id}
                className="paper-card flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <CategoryIconBadge
                    icon={resolveCategoryIconKey(c.icon, c.name, c.type)}
                    categoryName={c.name}
                    categoryType={c.type}
                    size="sm"
                  />
                  <span className="truncate font-semibold text-ink">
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
            className="paper-card grid gap-2 p-4 sm:grid-cols-4"
          >
            <select
              value={newMapType}
              onChange={(e) =>
                setNewMapType(
                  e.target.value === "keyword" ? "keyword" : "merchant"
                )
              }
              className="field-paper px-3 py-2 text-sm"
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
              className="field-paper px-3 py-2 text-sm"
            />
            <select
              value={newMapCatId}
              onChange={(e) => setNewMapCatId(e.target.value)}
              className="field-paper px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="t-press rounded-xl bg-moss px-4 py-2 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
            >
              Thêm quy tắc
            </button>
          </form>

          {conflicts.length > 0 && (
            <div className="paper-inset rounded-2xl p-3 text-xs text-amber-900">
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
                className="paper-card flex items-center justify-between px-3 py-2 text-xs"
              >
                <span>
                  <strong className="text-ink-soft">
                    {m.match_type}
                  </strong>{" "}
                  <span className="font-semibold text-ink">
                    {m.pattern}
                  </span>{" "}
                  → <span className="text-moss">{m.category_name}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
