// 확인용 앱 인스턴스: 띄우기 전 읽기 전용 점검, 띄우기·준비 신호, 내가 띄운 것만 끄기.
//
// 원칙
// - 로컬만: 127.0.0.1에만 붙고, 주소가 로컬이 아니면 멈춘다. 운영 서버·운영 DB를 쓰지 않는다.
// - 실제 교재: 저장소의 content/·media/(git 밖, 이 맥에만 있는 실제 교재)를 읽기만 한다.
//   가짜 교재 E2E가 못 잡던 일(한글 파일 이름 404, 실제 자막 짝짓기, 그림 비율)을 보려고.
// - 버리는 DB: 학습 기록 DB(DATA_DIR)는 운영에서 받아 둔 data/study.db가 아니라 매번 새 임시 폴더.
// - 암호: .env.local 값을 읽지 않고, 띄울 때마다 새로 만든 값을 이 프로세스 안에서만 쓴다(찍지 않는다).

import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";

export const REPO = path.resolve(import.meta.dirname, "..", "..");

/**
 * 실제 교재(content/·media/)를 읽을 저장소. 기본은 이 저장소. git worktree에는 git 밖 교재가
 * 없으므로 `VERIFY_DATA_ROOT=<원래 저장소>`로 그쪽 폴더를 읽기만 하게 가리킨다(복사·링크하지 않는다).
 */
export const DATA_ROOT = process.env.VERIFY_DATA_ROOT
  ? path.resolve(process.env.VERIFY_DATA_ROOT)
  : REPO;

export interface Instance {
  baseUrl: string;
  port: number;
  password: string;
  pid: number;
  dataDir: string;
  child: ChildProcess;
}

/** 포트에 아무도 없는지 127.0.0.1에서 잠깐 열어 본다(읽기 전용, 바깥으로 나가지 않음) */
function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, "127.0.0.1", () => srv.close(() => resolve(true)));
  });
}

export async function pickPort(from = 3490, to = 3499): Promise<number> {
  for (let p = from; p <= to; p++) if (await portFree(p)) return p;
  throw new Error(
    `${from}~${to} 포트가 모두 쓰이고 있다. 남이 띄운 것은 끄지 않는다`,
  );
}

export function assertLocal(url: string) {
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost")
    throw new Error(
      `로컬 주소가 아니다: ${host}. 이 확인은 로컬 인스턴스에만 한다`,
    );
}

/**
 * 띄우기 전 읽기 전용 점검. 하나라도 틀리면 띄우지 않는다.
 * 돌려주는 줄은 증거 로그에 남긴다.
 */
export function preflight(opts: { needBuild: boolean }): string[] {
  const lines: string[] = [];
  const need = (root: string, rel: string, why: string) => {
    const p = path.join(root, rel);
    if (!existsSync(p))
      throw new Error(
        `${p}이 없다(${why}). docs/DEPLOY.md의 git 밖 데이터를 먼저 두거나 VERIFY_DATA_ROOT로 가리킨다`,
      );
    lines.push(`있음: ${p}`);
  };
  need(DATA_ROOT, "content/textbook/ilmuta.json", "실제 교재 글");
  need(DATA_ROOT, "content/transcripts/ilmuta", "실제 강의 자막");
  need(DATA_ROOT, "media/ilmuta", "실제 교재 오디오");
  need(DATA_ROOT, "content/textbook/ilmunta.json", "일문따 교재 글");
  need(DATA_ROOT, "content/transcripts/ilmunta", "일문따 강의 자막");
  need(DATA_ROOT, "media/ilmunta", "일문따 교재 오디오");
  need(DATA_ROOT, "media/kana", "가나 소리");
  if (opts.needBuild)
    need(REPO, ".next/BUILD_ID", "--no-build로 부르면 빌드가 있어야 한다");
  return lines;
}

/** `pnpm build`. 로그는 증거 폴더에 */
export function build(logFile: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const out = createWriteStream(logFile);
    const child = spawn("pnpm", ["build"], { cwd: REPO });
    child.stdout.pipe(out);
    child.stderr.pipe(out);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`pnpm build 실패(${code}), ${logFile}`)),
    );
  });
}

/** 빌드한 앱을 127.0.0.1에 띄우고 /login이 200을 줄 때까지 기다린다(준비 신호) */
export async function start(logFile: string): Promise<Instance> {
  const port = await pickPort();
  const baseUrl = `http://127.0.0.1:${port}`;
  assertLocal(baseUrl);
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "study-ja-verify-db-"));
  if (path.resolve(dataDir).startsWith(path.join(REPO, "data")))
    throw new Error("임시 DB 자리가 저장소 data/ 안이다");
  const password = randomBytes(12).toString("hex");
  const out = createWriteStream(logFile);
  const child = spawn(
    path.join(REPO, "node_modules", ".bin", "next"),
    ["start", "--port", String(port), "--hostname", "127.0.0.1"],
    {
      cwd: REPO,
      // 자기 프로세스 묶음을 만들어, 끌 때 next가 띄운 자식까지 이 묶음만 끈다
      detached: true,
      env: {
        ...process.env,
        CONTENT_DIR: path.join(DATA_ROOT, "content"),
        MEDIA_DIR: path.join(DATA_ROOT, "media"),
        DATA_DIR: dataDir,
        // .env.local보다 프로세스 환경이 먼저다. 운영 암호를 쓰지 않는다
        SITE_PASSWORD: password,
        SESSION_SECRET: randomBytes(32).toString("hex"),
        // 날짜에 따라 달라지는 화면(기대 일정)을 ?now=로 넣어 본다. 이 로컬 인스턴스에서만 켠다
        ALLOW_NOW_PARAM: "1",
      },
    },
  );
  child.stdout?.pipe(out);
  child.stderr?.pipe(out);
  if (!child.pid) throw new Error("next start를 띄우지 못함");
  const inst = { baseUrl, port, password, pid: child.pid, dataDir, child };

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(`next start가 바로 꺼짐(${child.exitCode}), ${logFile}`);
    try {
      const res = await fetch(`${baseUrl}/login`);
      if (res.status === 200) return inst;
    } catch {
      // 아직 안 열림
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  await stop(inst);
  throw new Error(`60초 안에 ${baseUrl}/login이 200을 주지 않음, ${logFile}`);
}

/**
 * 내가 띄운 것만 끈다: 띄울 때 받은 프로세스 묶음과 임시 DB 폴더. 증거 폴더는 건드리지 않는다.
 * 돌려주는 줄은 정리 기록으로 남긴다.
 */
export async function stop(inst: Instance): Promise<string[]> {
  const lines: string[] = [];
  if (inst.child.exitCode === null) {
    try {
      process.kill(-inst.pid, "SIGTERM");
    } catch {
      // 이미 꺼짐
    }
    const deadline = Date.now() + 10_000;
    while (inst.child.exitCode === null && Date.now() < deadline)
      await new Promise((r) => setTimeout(r, 200));
    if (inst.child.exitCode === null) {
      try {
        process.kill(-inst.pid, "SIGKILL");
      } catch {
        // 이미 꺼짐
      }
    }
  }
  lines.push(`끔: next start 프로세스 묶음 ${inst.pid}(포트 ${inst.port})`);
  rmSync(inst.dataDir, { recursive: true, force: true });
  lines.push(`지움: 임시 DB 폴더 ${inst.dataDir}`);
  const stillUp = await fetch(`${inst.baseUrl}/login`).then(
    () => true,
    () => false,
  );
  lines.push(
    stillUp
      ? `남음: ${inst.baseUrl}이 아직 답한다`
      : `확인: ${inst.baseUrl} 꺼짐`,
  );
  return lines;
}
