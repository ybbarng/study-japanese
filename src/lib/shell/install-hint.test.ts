import { describe, expect, it } from "vitest";
import { installHint, installPlatform } from "./install-hint";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const env = (over: Partial<Parameters<typeof installHint>[0]>) => ({
  installed: false,
  userAgent: ANDROID,
  maxTouchPoints: 5,
  dismissed: false,
  ...over,
});

describe("installHint", () => {
  it("안드로이드 브라우저로 열었고 닫은 적이 없으면 안드로이드 안내를 보인다", () => {
    expect(installHint(env({}))).toBe("android");
  });

  it("아이폰 Safari로 열었으면 iOS 안내를 보인다", () => {
    expect(installHint(env({ userAgent: IPHONE }))).toBe("ios");
  });

  it("이미 설치한 앱으로 열었으면 폰이어도 보이지 않는다", () => {
    expect(installHint(env({ installed: true }))).toBeNull();
    expect(installHint(env({ userAgent: IPHONE, installed: true }))).toBeNull();
  });

  it("한 번 닫았으면 다시 보이지 않는다", () => {
    expect(installHint(env({ dismissed: true }))).toBeNull();
  });

  it("맥·윈도우 PC 브라우저에는 보이지 않는다", () => {
    expect(installHint(env({ userAgent: MAC, maxTouchPoints: 0 }))).toBeNull();
    expect(
      installHint(env({ userAgent: WINDOWS, maxTouchPoints: 0 })),
    ).toBeNull();
  });
});

describe("installPlatform", () => {
  it("맥 UA라도 터치 점이 여럿이면 iPadOS로 본다", () => {
    expect(installPlatform(MAC, 5)).toBe("ios");
    expect(installPlatform(MAC, 0)).toBe("other");
  });
});
