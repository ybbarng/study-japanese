// 확인 증거: 그림·판정·브라우저 로그를 한 폴더에 모은다.
// 자리는 .claude/screenshots/verify/<시각>/ (git 밖, .gitignore). 교재 글이 찍히므로 git에 넣지 않는다.

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { REPO } from "./instance";

export interface Check {
  flow: string;
  view: string;
  name: string;
  ok: boolean;
  /** 사람이 읽는 한 줄. 교재 글은 넣지 않는다(시각·개수·상태만) */
  detail: string;
  shot?: string;
}

export class Evidence {
  readonly dir: string;
  readonly checks: Check[] = [];

  constructor(stamp: string) {
    this.dir = path.join(REPO, ".claude", "screenshots", "verify", stamp);
    mkdirSync(this.dir, { recursive: true });
  }

  file(name: string): string {
    return path.join(this.dir, name);
  }

  /** 브라우저 콘솔·요청·판정 등 한 줄 기록(events.jsonl). 교재 글이 들어갈 수 있어 git 밖에만 둔다 */
  log(kind: string, data: Record<string, unknown>) {
    appendFileSync(
      this.file("events.jsonl"),
      `${JSON.stringify({ at: new Date().toISOString(), kind, ...data })}\n`,
    );
  }

  async shot(page: Page, name: string): Promise<string> {
    const file = `${name}.png`;
    await page.screenshot({ path: this.file(file), fullPage: false });
    return file;
  }

  check(c: Check) {
    this.checks.push(c);
    this.log("check", { ...c });
    console.log(
      `${c.ok ? "통과" : "실패"} [${c.flow}/${c.view}] ${c.name} — ${c.detail}`,
    );
  }

  /** 판정 표(report.md)와 요약(summary.json) */
  write(extra: { cleanup: string[]; preflight: string[]; baseUrl?: string }) {
    const failed = this.checks.filter((c) => !c.ok);
    const rows = this.checks.map(
      (c) =>
        `| ${c.ok ? "통과" : "**실패**"} | ${c.flow} | ${c.view} | ${c.name} | ${c.detail} | ${c.shot ? `[그림](${c.shot})` : ""} |`,
    );
    const md = [
      "# 앱 확인 결과",
      "",
      `- 인스턴스: ${extra.baseUrl ?? "(띄우지 못함)"} (로컬, 실제 교재, 임시 DB)`,
      `- 판정: ${this.checks.length}개 중 실패 ${failed.length}개`,
      "",
      "| 판정 | 기능 | 화면 | 확인 | 세부 | 증거 |",
      "| --- | --- | --- | --- | --- | --- |",
      ...rows,
      "",
      "## 띄우기 전 점검",
      ...extra.preflight.map((l) => `- ${l}`),
      "",
      "## 정리",
      ...extra.cleanup.map((l) => `- ${l}`),
      "",
      "로그: events.jsonl(브라우저 콘솔·요청·판정), server.log, build.log",
      "",
    ].join("\n");
    writeFileSync(this.file("report.md"), md);
    writeFileSync(
      this.file("summary.json"),
      `${JSON.stringify({ total: this.checks.length, failed: failed.length, checks: this.checks }, null, 2)}\n`,
    );
  }

  /** 정리 뒤에 증거가 남아 있는지. 그림이 판정 수만큼 없거나 보고서가 없으면 실패 줄을 돌려준다 */
  verifyKept(): string[] {
    const problems: string[] = [];
    if (!existsSync(this.file("report.md"))) problems.push("report.md가 없다");
    for (const c of this.checks)
      if (
        c.shot &&
        !(existsSync(this.file(c.shot)) && statSync(this.file(c.shot)).size > 0)
      )
        problems.push(`그림이 없다: ${c.shot}`);
    if (readdirSync(this.dir).filter((f) => f.endsWith(".png")).length === 0)
      problems.push("그림이 하나도 없다");
    return problems;
  }
}
