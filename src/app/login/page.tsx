import { PasswordField } from "@/components/auth/password-field";
import { safeNextPath } from "@/lib/auth/safe-next";

const NOTICE_ID = "login-notice";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; locked?: string }>;
}) {
  const { next, error, locked } = await searchParams;
  const lockedMinutes = Number(locked);
  const notice =
    lockedMinutes > 0
      ? `틀린 시도가 많아 잠시 잠겼어요. 약 ${lockedMinutes}분 뒤에 다시 해 주세요. 이미 로그인된 기기는 그대로 쓸 수 있어요.`
      : error
        ? "암호가 맞지 않아요."
        : null;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6">
      <p
        lang="ja"
        className="font-ja-serif text-6xl font-bold tracking-widest text-ink"
      >
        ようこそ
      </p>
      <p className="mt-3 text-ink-soft">학습 기록을 저장하려면 로그인하세요</p>
      <form
        method="post"
        action="/api/login"
        className="mt-12 flex w-full max-w-xs flex-col gap-3 lg:max-w-sm"
      >
        <input type="hidden" name="next" value={safeNextPath(next ?? "/")} />
        <label className="sr-only" htmlFor="password">
          암호
        </label>
        <PasswordField
          invalid={notice !== null}
          describedBy={notice ? NOTICE_ID : undefined}
        />
        {notice ? (
          <p
            id={NOTICE_ID}
            role="alert"
            className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent"
          >
            {notice}
          </p>
        ) : null}
        <button
          type="submit"
          className="h-14 rounded-2xl bg-accent text-lg font-medium text-white active:opacity-80"
        >
          들어가기
        </button>
      </form>
    </main>
  );
}
