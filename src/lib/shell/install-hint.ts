// 첫 화면의 "폰 홈 화면에 설치" 안내를 보일지와 어떤 말로 보일지.
// 이미 설치해 앱으로 열었으면(standalone·fullscreen, iOS navigator.standalone) 보이지 않는다.
// PC 브라우저에도 보이지 않는다(걸으며 듣는 폰에서만 쓸모가 있다). 닫으면 다시 보이지 않는다.

export type InstallPlatform = "android" | "ios" | "other";

export interface InstallEnv {
  /** 설치한 앱으로 열렸는지(display-mode standalone·fullscreen 또는 iOS navigator.standalone) */
  installed: boolean;
  userAgent: string;
  /** iPadOS는 맥처럼 보이므로 터치 점 수로 가린다 */
  maxTouchPoints: number;
  /** 전에 닫았는지 */
  dismissed: boolean;
}

/** 폰·태블릿 종류. 맥 UA에 터치 점이 여럿이면 iPadOS */
export function installPlatform(
  userAgent: string,
  maxTouchPoints: number,
): InstallPlatform {
  if (/Android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  return "other";
}

/** 보일 안내 종류. 보이지 않으면 null */
export function installHint(env: InstallEnv): InstallPlatform | null {
  if (env.installed || env.dismissed) return null;
  const platform = installPlatform(env.userAgent, env.maxTouchPoints);
  return platform === "other" ? null : platform;
}

/** 닫은 것을 기억하는 브라우저 저장 이름 */
export const INSTALL_HINT_DISMISSED_KEY = "install-hint-dismissed";
