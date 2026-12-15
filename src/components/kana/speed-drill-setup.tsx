"use client";

import type { ReactNode } from "react";
import { type CardId, cardChar } from "@/lib/kana/data";
import {
  BASIC_ROWS,
  type DrillFormat,
  type DrillMode,
  type DrillPrefs,
  roundLength,
} from "@/lib/kana/drill";
import { cn, Glyph, PrimaryButton } from "./ui";

/**
 * 빠르게 쓰기 고르는 화면: 쓰는 방식(손·자판), 판(60초·20문제), 범위(배운 글자 자동·직접 고르기).
 * `fixedScope`를 주면(레슨 끝·오늘 할 것에서 온 판) 범위 고르기 대신 그 범위 설명만 보인다.
 */
export function DrillSetup({
  prefs,
  onPrefs,
  pool,
  short,
  fixedScope,
  best,
  onStart,
}: {
  prefs: DrillPrefs;
  onPrefs: (p: DrillPrefs) => void;
  pool: CardId[];
  short: boolean;
  fixedScope: string | null;
  best: string | null;
  onStart: () => void;
}) {
  const set = (p: Partial<DrillPrefs>) => onPrefs({ ...prefs, ...p });
  const custom = prefs.custom;
  const setCustom = (c: Partial<DrillPrefs["custom"]>) =>
    set({ custom: { ...custom, ...c } });
  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const timed = roundLength("timed", short) / 1000;
  const count = roundLength("count", short);

  return (
    <div className="flex flex-1 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-2">
      <div className="flex flex-col items-center gap-2 text-center lg:gap-3 lg:pt-6">
        <Glyph className="px-6 text-5xl text-accent lg:py-4 lg:text-7xl">
          速書
        </Glyph>
        <h2 className="text-2xl font-bold">빠르게 쓰기</h2>
        <p className="max-w-sm text-ink-soft">
          소리를 듣고 그 글자를 되도록 빨리 써요. 목표 시간 안에 쓰면 빛나고,
          느리거나 틀린 글자는 더 자주 나와요. 틀리면 바로 정답을 보고 한 번 더
          써요.
        </p>
        {best && <p className="text-sm text-ink-faint">{best}</p>}
      </div>

      <div className="flex flex-col gap-4 lg:gap-5">
        <Field label="쓰는 방식">
          <Choice<DrillMode>
            value={prefs.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { v: "hand", label: "손으로 그리기" },
              { v: "keys", label: "자판으로 치기" },
            ]}
          />
        </Field>
        <Field label="한 판">
          <Choice<DrillFormat>
            value={prefs.format}
            onChange={(format) => set({ format })}
            options={[
              { v: "timed", label: `${timed}초 도전` },
              { v: "count", label: `${count}문제` },
            ]}
          />
        </Field>
        <Field label="나올 글자">
          {fixedScope ? (
            <p className="text-sm text-ink-soft">{fixedScope}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <Choice<"auto" | "custom">
                value={prefs.scopeKind}
                onChange={(scopeKind) => set({ scopeKind })}
                options={[
                  { v: "auto", label: "배운 글자 자동" },
                  { v: "custom", label: "직접 고르기" },
                ]}
              />
              {prefs.scopeKind === "custom" && (
                <div className="flex flex-col gap-2" data-drill-custom>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["hira", "ひらがな"],
                        ["kata", "カタカナ"],
                      ] as const
                    ).map(([sc, label]) => (
                      <Chip
                        key={sc}
                        on={custom.scripts.includes(sc)}
                        onClick={() =>
                          setCustom({ scripts: toggle(custom.scripts, sc) })
                        }
                        lang="ja"
                      >
                        {label}
                      </Chip>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BASIC_ROWS.map((r) => (
                      <Chip
                        key={r.row}
                        on={custom.rows.includes(r.row)}
                        onClick={() =>
                          setCustom({ rows: toggle(custom.rows, r.row) })
                        }
                        label={`${r.label}행`}
                      >
                        <span lang="ja">{r.label}</span>행
                      </Chip>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      on={custom.dakuten}
                      onClick={() => setCustom({ dakuten: !custom.dakuten })}
                    >
                      탁음·반탁음
                    </Chip>
                    <Chip
                      on={custom.yoon}
                      onClick={() => setCustom({ yoon: !custom.yoon })}
                    >
                      요음·외래어 조합 (자판만)
                    </Chip>
                  </div>
                </div>
              )}
            </div>
          )}
        </Field>

        <div
          className="rounded-2xl bg-bg-raised p-3"
          data-drill-pool={pool.length}
        >
          {pool.length > 0 ? (
            <>
              <p className="text-xs text-ink-faint">
                {pool.length}글자에서 나와요
              </p>
              <p
                lang="ja"
                // 폰은 두 줄까지만. 다 펼치면 "시작"이 화면 밖으로 밀린다
                className="mt-1 line-clamp-2 text-xl leading-relaxed tracking-wider lg:line-clamp-none"
              >
                {pool.slice(0, 40).map(cardChar).join(" ")}
                {pool.length > 40 && " …"}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-soft">
              {prefs.scopeKind === "auto" && !fixedScope
                ? "아직 끝낸 레슨이 없어요. 레슨을 하나 끝내면 배운 글자로 열려요. 직접 고르기로 해 봐도 돼요."
                : "고른 글자가 없어요."}
            </p>
          )}
        </div>
        <PrimaryButton onClick={onStart} disabled={pool.length === 0}>
          시작
        </PrimaryButton>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink-faint">{label}</p>
      {children}
    </div>
  );
}

function Choice<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { v: T; label: string }[];
}) {
  return (
    <div className="flex gap-2">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "h-12 flex-1 rounded-2xl px-3 text-sm font-medium",
            value === o.v
              ? "bg-accent text-white"
              : "bg-bg-raised text-ink-soft",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
  lang,
  label,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  lang?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 text-sm",
        on ? "bg-accent text-white" : "bg-bg-sunken text-ink-soft",
      )}
    >
      {children}
    </button>
  );
}
