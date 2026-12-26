"use client";

import { useCallback, useEffect, useState } from "react";

interface CategoryItem {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default: boolean;
}

interface MappingItem {
  id: string;
  match_type: "merchant" | "keyword";
  pattern: string;
  category_id: string;
  category_name: string;
  category_type: "expense" | "income";
  is_default: boolean;
}

export function CategoriesAndMappingsManager() {
  const [tab, setTab] = useState<"categories" | "mappings">("categories");
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [mappings, setMappings] = useState<MappingItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"expense" | "income">("expense");

  const [newMatchType, setNewMatchType] = useState<"merchant" | "keyword">(
    "merchant"
  );
  const [newPattern, setNewPattern] = useState("");
  const [newMapCategoryId, setNewMapCategoryId] = useState("");

  const reloadAll = useCallback(async () => {
    const [catRes, mapRes] = await Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/mappings").then((r) => r.json()),
    ]);
    if (catRes?.ok) {
      const list = (catRes.data.categories ?? []) as CategoryItem[];
      setCategories(list);
      if (list.length > 0 && !newMapCategoryId) {
        setNewMapCategoryId(list[0].id);
      }
    }
    if (mapRes?.ok) {
      setMappings((mapRes.data.mappings ?? []) as MappingItem[]);
    }
  }, [newMapCategoryId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/mappings").then((r) => r.json()),
    ])
      .then(([catRes, mapRes]) => {
        if (cancelled) return;
        if (catRes?.ok) {
          const list = (catRes.data.categories ?? []) as CategoryItem[];
          setCategories(list);
          if (list.length > 0) setNewMapCategoryId(list[0].id);
        }
        if (mapRes?.ok) {
          setMappings((mapRes.data.mappings ?? []) as MappingItem[]);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Không thể tải danh mục và mapping.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!newCatName.trim()) return;

    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName.trim(), type: newCatType }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không thêm được danh mục.");
      return;
    }
    setNewCatName("");
    setInfoMsg("Đã thêm danh mục cá nhân.");
    await reloadAll();
  }

  async function handleDeleteCategory(id: string) {
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không xóa được danh mục.");
      return;
    }
    setInfoMsg("Đã xóa danh mục cá nhân.");
    await reloadAll();
  }

  async function handleAddMapping(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!newPattern.trim() || !newMapCategoryId) return;

    const res = await fetch("/api/mappings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        match_type: newMatchType,
        pattern: newPattern.trim(),
        category_id: newMapCategoryId,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không thêm được quy tắc.");
      return;
    }
    setNewPattern("");
    setInfoMsg("Đã thêm quy tắc ánh xạ AI cá nhân.");
    await reloadAll();
  }

  async function handleDeleteMapping(id: string) {
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await fetch(`/api/mappings/${id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      setErrorMsg(json?.error?.message ?? "Không xóa được quy tắc.");
      return;
    }
    setInfoMsg("Đã xóa quy tắc ánh xạ.");
    await reloadAll();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Danh mục &amp; Mapping AI
        </h1>
        <p className="text-xs text-slate-500">
          Quy tắc <code>merchant</code> được ưu tiên trước <code>keyword</code>{" "}
          khi AI phân loại.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`rounded-lg py-2 text-sm font-semibold ${
            tab === "categories"
              ? "bg-white text-teal-800 shadow-sm"
              : "text-slate-600"
          }`}
        >
          Danh mục ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("mappings")}
          className={`rounded-lg py-2 text-sm font-semibold ${
            tab === "mappings"
              ? "bg-white text-teal-800 shadow-sm"
              : "text-slate-600"
          }`}
        >
          Mapping ({mappings.length})
        </button>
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

      {tab === "categories" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCategory}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <p className="text-sm font-semibold text-slate-800">
              Thêm danh mục cá nhân
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={60}
                required
                placeholder="Ví dụ: Thú cưng"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newCatType}
                onChange={(e) =>
                  setNewCatType(
                    e.target.value === "income" ? "income" : "expense"
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                <option value="expense">Chi</option>
                <option value="income">Thu</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Thêm danh mục
            </button>
          </form>

          <ul className="space-y-2">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {cat.name}
                  </span>
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      cat.type === "income"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {cat.type === "income" ? "Thu" : "Chi"}
                  </span>
                </div>
                {cat.is_default ? (
                  <span className="text-xs text-slate-400">Mặc định</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCategory(cat.id)}
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Xóa
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleAddMapping}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <p className="text-sm font-semibold text-slate-800">
              Thêm quy tắc ánh xạ cá nhân
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newMatchType}
                onChange={(e) =>
                  setNewMatchType(
                    e.target.value === "keyword" ? "keyword" : "merchant"
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium"
              >
                <option value="merchant">Merchant</option>
                <option value="keyword">Keyword</option>
              </select>
              <input
                type="text"
                maxLength={80}
                required
                placeholder="vd: Katinat"
                value={newPattern}
                onChange={(e) => setNewPattern(e.target.value)}
                className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <select
              value={newMapCategoryId}
              onChange={(e) => setNewMapCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  → {c.name} ({c.type === "income" ? "Thu" : "Chi"})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Thêm quy tắc
            </button>
          </form>

          <ul className="space-y-1.5">
            {mappings.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span
                    className={`mr-1.5 rounded px-1.5 py-0.5 font-semibold ${
                      m.match_type === "merchant"
                        ? "bg-indigo-100 text-indigo-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {m.match_type}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {m.pattern}
                  </span>
                  <span className="mx-1 text-slate-400">→</span>
                  <span className="text-teal-800">{m.category_name}</span>
                </div>
                {m.is_default ? (
                  <span className="shrink-0 text-[11px] text-slate-400">
                    Mặc định
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleDeleteMapping(m.id)}
                    className="shrink-0 rounded border border-red-200 px-2 py-0.5 font-medium text-red-700 hover:bg-red-50"
                  >
                    Xóa
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
