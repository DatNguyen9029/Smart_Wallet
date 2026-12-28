"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

interface LoginFormProps {
  configured: boolean;
  nextPath?: string;
}

export function LoginForm({ configured, nextPath = "/" }: LoginFormProps) {
  const router = useRouter();
  const formWrapRef = useRef<HTMLDivElement | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  const triggerShake = () => {
    const el = formWrapRef.current;
    if (!el) return;
    el.classList.remove("is-shaking");
    void el.offsetWidth;
    el.classList.add("is-shaking");
    window.setTimeout(() => el.classList.remove("is-shaking"), 320);
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!configured) {
      setErrorMessage(
        "Hệ thống đăng nhập tạm thời chưa khả dụng. Vui lòng quay lại sau."
      );
      triggerShake();
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage("Vui lòng nhập đầy đủ email và mật khẩu.");
      triggerShake();
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(
          "Đăng nhập không thành công. Kiểm tra lại email hoặc mật khẩu."
        );
        triggerShake();
        return;
      }

      router.replace(safeNext);
      router.refresh();
    } catch {
      setErrorMessage(
        "Không thể kết nối đến hệ thống xác thực. Vui lòng thử lại."
      );
      triggerShake();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div ref={formWrapRef} className={`t-input ${errorMessage ? "is-error" : ""}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!configured && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"
          >
            Hệ thống đăng nhập tạm thời chưa khả dụng. Vui lòng quay lại sau.
          </div>
        )}

        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-semibold text-ink-soft"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            disabled={!configured || isSubmitting}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ban@example.com"
            className="field-paper px-3.5 py-2.5 text-sm disabled:bg-paper-deep disabled:opacity-70"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-xs font-semibold text-ink-soft"
          >
            Mật khẩu
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              disabled={!configured || isSubmitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="field-paper py-2.5 pr-11 pl-3.5 text-sm disabled:bg-paper-deep disabled:opacity-70"
            />
            <button
              id="toggle-password-visibility"
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              aria-pressed={showPassword}
              className="t-press absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-soft hover:bg-paper-deep hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="t-fade-up rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {errorMessage}
          </p>
        )}

        <button
          id="btn-login-submit"
          type="submit"
          disabled={!configured || isSubmitting}
          className="t-press inline-flex w-full items-center justify-center gap-2 rounded-xl bg-moss px-4 py-2.5 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang đăng nhập...
            </>
          ) : (
            "Đăng nhập"
          )}
        </button>
      </form>
    </div>
  );
}
