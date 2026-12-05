"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { rememberInviteFromUrl } from "../../lib/invite";

type AuthMode = "login" | "register";
type FieldErrors = {
  email?: string;
  password?: string;
  confirmPassword?: string;
  fullName?: string;
};

export function AuthForm({ mode }: { mode: AuthMode }) {
  const isRegister = mode === "register";
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 從邀請連結被導到登入頁時，先記住邀請碼
  useEffect(() => { rememberInviteFromUrl(); }, []);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    const formData = new FormData(event.currentTarget);
    const fullName = String(formData.get("fullName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const nextErrors: FieldErrors = {};

    if (isRegister && !fullName) {
      nextErrors.fullName = "請輸入姓名。";
    }

    if (!email) {
      nextErrors.email = "請輸入電子郵件。";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "請輸入有效的電子郵件格式。";
    }

    if (!password) {
      nextErrors.password = "請輸入密碼。";
    } else if (isRegister && password.length < 8) {
      nextErrors.password = "密碼至少需要 8 個字元。";
    }

    if (isRegister && !confirmPassword) {
      nextErrors.confirmPassword = "請再次輸入密碼。";
    } else if (isRegister && password !== confirmPassword) {
      nextErrors.confirmPassword = "兩次輸入的密碼不一致。";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (isRegister) {
        const supabase = createClient();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) {
          setNotice(error.message.includes("already registered") ? "這個電子郵件已經註冊過了。" : `註冊失敗：${error.message}`);
          return;
        }
        // 註冊成功後清除目前瀏覽器的登入狀態，讓使用者回到登入頁自行登入。
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) {
          setNotice(`帳號已建立，但登出失敗：${signOutError.message}。請先登出後再登入。`);
          return;
        }
        window.location.assign("/login?registered=1");
        return;
      }

      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === "email_not_confirmed") {
          setNotice("此電子郵件尚未完成驗證，請先至信箱點擊驗證連結。");
        } else if (error.code === "invalid_credentials") {
          setNotice("帳號或密碼錯誤，請重新確認後再試。");
        } else {
          setNotice("登入服務目前無法使用，請稍後再試。");
        }
        return;
      }

      window.location.assign(new URL("/", window.location.href));
    } catch {
      setNotice("登入服務目前無法使用，請稍後再試。");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="auth-brand" href="/" aria-label="日日示範行事曆">
          <span className="auth-brand-mark" aria-hidden="true">日</span>
          <span>日日<span className="heading-period">.</span></span>
        </Link>

        <p className="auth-eyebrow">把時間留給重要的事</p>
        <h1 id="auth-title">{isRegister ? "建立你的帳號" : "歡迎回來"}</h1>
        <p className="auth-description">
          {isRegister ? "建立帳號後，開始安排你的每一天。" : "登入以繼續規劃你的每一天。"}
        </p>

        <form className="auth-form" noValidate onSubmit={submitForm}>
          {isRegister && (
            <label className="auth-field" htmlFor="fullName">
              姓名
              <input
                autoComplete="name"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "full-name-error" : undefined}
                id="fullName"
                name="fullName"
                placeholder="請輸入你的姓名"
                type="text"
              />
              {errors.fullName && <span className="auth-error" id="full-name-error">{errors.fullName}</span>}
            </label>
          )}

          <label className="auth-field" htmlFor="email">
            電子郵件
            <input
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "email-error" : undefined}
              id="email"
              name="email"
              placeholder="name@example.com"
              type="email"
            />
            {errors.email && <span className="auth-error" id="email-error">{errors.email}</span>}
          </label>

          <label className="auth-field" htmlFor="password">
            密碼
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "password-error" : undefined}
              id="password"
              name="password"
              placeholder={isRegister ? "至少 8 個字元" : "輸入密碼"}
              type="password"
            />
            {errors.password && <span className="auth-error" id="password-error">{errors.password}</span>}
          </label>

          {isRegister && (
            <label className="auth-field" htmlFor="confirmPassword">
              確認密碼
              <input
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined}
                id="confirmPassword"
                name="confirmPassword"
                placeholder="再次輸入密碼"
                type="password"
              />
              {errors.confirmPassword && (
                <span className="auth-error" id="confirm-password-error">
                  {errors.confirmPassword}
                </span>
              )}
            </label>
          )}

          <button className="auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? (isRegister ? "建立中..." : "登入中...") : isRegister ? "建立帳號" : "登入"}
          </button>
        </form>

        <p className="auth-notice" role="status" aria-live="polite">
          {notice}
        </p>

        <p className="auth-switch">
          {isRegister ? "已經有帳號了？" : "還沒有帳號？"}{" "}
          <Link href={isRegister ? "/login" : "/register"}>
            {isRegister ? "前往登入" : "建立帳號"}
          </Link>
        </p>

        <Link className="auth-calendar-link" href="/">
          返回示範行事曆
        </Link>
      </section>
    </main>
  );
}