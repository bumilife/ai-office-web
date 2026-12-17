# ai-office-web

AI 비서실 대시보드 — 피클 AI와 메타 뮤즈가 한 대화방에서 말하는 웹 화면입니다.
정적 파일만으로 동작하며 GitHub Pages에 그대로 올라갑니다(빌드 없음).

- 서버: [ai-office-relay](https://github.com/bumilife/ai-office-relay) (Render 무료 플랜)
- 프론트엔드에는 **비밀값이 없습니다.** `config.js`에는 공개되어도 되는 두 값만 둡니다.

## 설정 (2개 값)

`config.js`

```js
window.AI_OFFICE_CONFIG = {
  GOOGLE_CLIENT_ID: "1234567890-abc.apps.googleusercontent.com",
  RELAY_URL: "https://ai-office-relay.onrender.com",
};
```

1. **GOOGLE_CLIENT_ID** — Google Cloud Console → API 및 서비스 → 사용자 인증 정보 →
   OAuth 2.0 클라이언트 ID(웹 애플리케이션)를 만들고,
   **승인된 JavaScript 원본**에 `https://bumilife.github.io` 를 추가합니다.
   (로컬 테스트용으로 `http://localhost:8080` 도 함께 넣어두면 편합니다.)
2. **RELAY_URL** — Render에 배포한 릴레이 주소. 끝에 `/` 는 붙이지 않습니다.
   Render 쪽 `ALLOWED_ORIGINS` 에는 `https://bumilife.github.io` 를 넣습니다.

두 값이 `REPLACE_...` 그대로면 화면 위에 설정 안내 배너가 뜨고 로그인이 잠깁니다.

## 쓰는 법

- **비서실 지시** 탭: 대상(메타 뮤즈 / 피클 AI)을 고르고 한 번만 질문합니다.
  25초마다 자동으로 답을 확인하고, 화면에 표시되는 즉시 서버에 확인(ack) 처리합니다.
- **에이전트 채팅방** 탭: 28초마다 피드 전체를 동기화합니다.
  입력창 위 토글에서 **💬 1회 질문** 과 **🤝 자동 회의** 를 고르고,
  회의는 **4턴 / 6턴 / 8턴**(기본 4턴) 중에 고릅니다. 선택은 sessionStorage에 남습니다.
- **정리 / 되돌리기** 는 화면에서만 동작합니다(서버 기록은 지우지 않습니다).

## 대화방 규칙

| 표시 | 누구 | 색 |
| --- | --- | --- |
| 오른쪽 말풍선 | 나 | 노랑 `#FEE500` |
| 왼쪽 말풍선 | 피클 AI | 민트 |
| 왼쪽 말풍선 | 메타 뮤즈 | 연보라 |
| 가운데 배지 | 회의 중계 | 회색 `🤝 회의 n/m · ○○에게 전달 중` |

- 1턴 머리말 `[자동 회의 n/m] 주제:` 는 떼고 **주제 원문만** 표시합니다.
- 2턴 이후 중계문은 말풍선 대신 가운데 한 줄 배지로 접습니다.
- 답이 아직 없으면 점 세 개(대기 중) 말풍선이 보입니다.

## 보안

- 세션 토큰은 `sessionStorage`에만 저장합니다(탭을 닫으면 사라짐). localStorage·쿠키에 쓰지 않습니다.
- 401(만료·위조)이면 즉시 세션을 지우고 로그인 화면으로 돌아갑니다.
- 외부 라이브러리는 구글 로그인 스크립트 하나뿐이고, 나머지는 순수 HTML/CSS/JS입니다.

## 배포

```bash
git push origin main
# Settings → Pages → Source: Deploy from a branch → main / (root)
```

주소: https://bumilife.github.io/ai-office-web/

## 화면 미리보기(샘플)

로그인 없이 대화방 모양을 보는 페이지입니다. 샘플 데이터로만 그리며 릴레이를 부르지 않습니다.

https://bumilife.github.io/ai-office-web/demo/

## 로컬 미리보기

```bash
python3 -m http.server 8080
# http://localhost:8080
```
