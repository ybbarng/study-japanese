/**
 * 화면 아래에 떠 있는 재생 막대(폰 MiniBar·PC DockBar)가 차지하는 높이. 막대가 뜨면 NowPlaying이 화면 끝에
 * 이만큼 빈자리를 두고, 한 화면짜리 화면(가나 Screen)은 자기 높이를 이만큼 줄인다. 아래 안전 영역이 있는
 * 기기에서는 막대가 그만큼 올라가므로 함께 커진다(없으면 6rem)
 */
export const PLAYER_BAR_SPACE =
  "calc(max(env(safe-area-inset-bottom), 0.75rem) + 5.25rem)";
