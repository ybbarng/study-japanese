import { defineConfig, devices } from "@playwright/test";
import { E2E_PASSWORD } from "./e2e/helpers/auth";

// 브라우저 E2E. 빌드해 둔 앱(next build)을 가짜 교재로 띄워 핵심 흐름을 돈다.
// `pnpm test:e2e`가 빌드한 뒤 부른다. 매 커밋 CI가 아니라 .github/workflows/e2e.yml에서 따로 돈다.

// 폰·PC 프로젝트마다 서버를 따로 띄운다. 들은 기록·받아 둔 강 같은 서버 상태가 서로 섞이지 않게
// 여러 작업 트리가 동시에 돌 때 포트가 부딪히지 않게 E2E_PORT_BASE로 옮길 수 있다(폰 = 기본, PC = 기본+1)
const PORT_BASE = Number(process.env.E2E_PORT_BASE ?? 3471);
const PHONE_PORT = PORT_BASE;
const DESKTOP_PORT = PORT_BASE + 1;
const urlOf = (port: number) => `http://localhost:${port}`;

function server(port: number) {
  return {
    command: "pnpm exec tsx e2e/serve.ts",
    url: `${urlOf(port)}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "ignore" as const,
    stderr: "pipe" as const,
    env: {
      E2E_PORT: String(port),
      SITE_PASSWORD: E2E_PASSWORD,
      SESSION_SECRET: "e2e-session-secret-0123456789abcdef0123456789",
    },
  };
}

const PHONE = { ...devices["Pixel 7"], baseURL: urlOf(PHONE_PORT) };
const DESKTOP = {
  ...devices["Desktop Chrome"],
  viewport: { width: 1440, height: 900 },
  baseURL: urlOf(DESKTOP_PORT),
};

/**
 * 출처 닫기처럼 서버 전체 설정을 잠시 바꾸는 시험. 다른 시험과 함께 돌면 그동안 방문자 화면이
 * 403·404를 받아 엉뚱한 시험이 들쭉날쭉 깨진다
 */
const SHARED_STATE = /source-toggle\.spec\.ts$/;

/**
 * 기대 일정 시험은 날짜를 정해 둔 들은 기록(가짜 교재에 없는 5강)을 서버에 넣고 "기록 없음"부터 본다.
 * 다른 시험이 기록을 남기기 전에, 다른 시험보다 먼저 돈다
 */
const RUNS_FIRST = /schedule\.spec\.ts$/;

/**
 * 재생 기록 시험은 3강 강의를 끝까지 들은 기록을 넣는다. 다른 시험(첫 화면이 아직 안 들은 3강을 "바로 틀 강"으로
 * 싣는 것을 보는 출처 닫기 시험 등)이 3강을 안 들은 강으로 보므로, 그 시험들이 다 끝난 뒤 맨 나중에 돈다.
 * 이어 듣기 시험도 여기서 돈다: 그 시험이 남긴 일문따 2과 강의 자리가 다른 시험의 시작 자리를 바꾸지 않게.
 * 활동 기록 시험도 여기서 돈다: 관리자로 가나 첫 레슨을 끝내 서버 가나 기록을 바꾸므로, 첫 화면(서버 가나 기록으로
 * "가나 · 첫 레슨"을 고름) 시험이 끝난 뒤에
 */
const RUNS_LAST = /(listen-history|resume|activity-stats)\.spec\.ts$/;

/**
 * 일무따 1~60강을 모두 들은 기록을 넣는 시험(버즈챌린지 일찍 시작). 강 화면의 들은 표시·바로 틀 강·재생 기록이
 * 모두 바뀌므로 맨 나중 시험(재생 기록)보다도 뒤에 돈다
 */
const RUNS_AFTER_ALL = /buzz-early\.spec\.ts$/;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 2,
  reporter: process.env.CI
    ? [
        ["github"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
      ]
    : [["list"]],
  use: {
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
    // 시험은 실제 마이크를 쓰지 않는다. 따라 말하기 화면이 녹음을 요청해도 맥의 권한 창이 뜨지 않게 가짜 장치로
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
      ],
    },
  },
  projects: [
    // 빈 서버 DB에서 먼저 도는 시험
    { name: "android-chrome-first", testMatch: RUNS_FIRST, use: PHONE },
    { name: "desktop-chrome-first", testMatch: RUNS_FIRST, use: DESKTOP },
    {
      // 평일엔 안드로이드 Chrome으로 걸으며 쓴다
      name: "android-chrome",
      testIgnore: [SHARED_STATE, RUNS_FIRST, RUNS_LAST, RUNS_AFTER_ALL],
      dependencies: ["android-chrome-first"],
      use: PHONE,
    },
    {
      // 주말엔 맥·윈도우 PC에 앉아 쓴다(docs/standing-rules.md "PC도 폰과 같은 급으로")
      name: "desktop-chrome",
      testIgnore: [SHARED_STATE, RUNS_FIRST, RUNS_LAST, RUNS_AFTER_ALL],
      dependencies: ["desktop-chrome-first"],
      use: DESKTOP,
    },
    // 서버 전체 설정을 바꾸는 시험: 같은 서버의 다른 시험이 다 끝난 뒤에 돈다
    {
      name: "android-chrome-sources",
      testMatch: SHARED_STATE,
      dependencies: ["android-chrome"],
      use: PHONE,
    },
    {
      name: "desktop-chrome-sources",
      testMatch: SHARED_STATE,
      dependencies: ["desktop-chrome"],
      use: DESKTOP,
    },
    {
      name: "android-chrome-last",
      testMatch: RUNS_LAST,
      dependencies: ["android-chrome-sources"],
      use: PHONE,
    },
    {
      name: "desktop-chrome-last",
      testMatch: RUNS_LAST,
      dependencies: ["desktop-chrome-sources"],
      use: DESKTOP,
    },
    {
      name: "android-chrome-after-all",
      testMatch: RUNS_AFTER_ALL,
      dependencies: ["android-chrome-last"],
      use: PHONE,
    },
    {
      name: "desktop-chrome-after-all",
      testMatch: RUNS_AFTER_ALL,
      dependencies: ["desktop-chrome-last"],
      use: DESKTOP,
    },
  ],
  webServer: [server(PHONE_PORT), server(DESKTOP_PORT)],
});
