import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { silentMp3 } from "./silent-mp3";

// 가짜 특별 부록(교재 글이 아니다). 줄 모양·시각·표 칸만 실제 부록 파일과 같다.

export const APPENDIX_SECONDS = 12;

export const APPENDIX_ITEM = {
  id: "A03-9",
  file: "3. 특별 부록/A03-9.mp3",
  durationSec: APPENDIX_SECONDS,
  title: "시험 부록 수",
  lines: [
    { start: 0.2, end: 1.5, ja: "시험 머리", heading: true },
    {
      start: 2,
      end: 4,
      ja: "テスト一",
      reading: "てすといち",
      ko: "시험 하나",
      cell: { table: "시험 표", row: "가", col: "1" },
    },
    {
      start: 5,
      end: 7,
      ja: "テスト二",
      reading: "てすとに",
      ko: "시험 둘",
      cell: { table: "시험 표", row: "가", col: "2" },
    },
    {
      start: 8,
      end: 10,
      ja: "テスト三",
      reading: "てすとさん",
      ko: "시험 셋",
      cell: { table: "시험 표", row: "나", col: "1" },
    },
  ],
};

export function writeFakeAppendix(contentDir: string, mediaDir: string) {
  mkdirSync(path.join(contentDir, "textbook"), { recursive: true });
  writeFileSync(
    path.join(contentDir, "textbook", "ilmuta-appendix.json"),
    JSON.stringify({ book: "ilmuta-appendix", items: [APPENDIX_ITEM] }),
  );
  const target = path.join(mediaDir, "ilmuta", APPENDIX_ITEM.file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, silentMp3(APPENDIX_SECONDS));
}
