# crypto-saving v2

Coinone 적립식 자동 매수 스크립트 (TypeScript/Node.js).

## 핵심 기능

- 단일 환경변수 `APP_CONFIG_JSON`으로 전체 설정 로드
- 여러 코인 동시 MARKET BUY (티커별 금액 설정)
- KRW 제외 코인 PnL 계산/표시 (리포트는 설정한 티커 + KRW만 표시)
- 주문 결과에 실제 체결 수량/체결 금액 표시(잔고 차이 기반)
- Discord 웹훅 전송 + stdout 동시 로깅
- GitHub Actions 및 로컬 환경 공통 실행

## 요구 환경

- Node.js 18+ (권장: 22 LTS)

## 설치

```bash
npm install
```

## 설정

기본적으로 루트의 `.env.json`을 읽습니다.  
`APP_CONFIG_JSON` 환경변수가 있으면 `.env.json`보다 우선합니다.

```json
{
  "exchange": {
    "access_token": "YOUR_ACCESS_TOKEN",
    "secret_key": "YOUR_SECRET_KEY"
  },
  "discord": {
    "webhook_url": "https://discord.com/api/webhooks/..."
  },
  "runtime": {
    "is_active": true,
    "quote_currency": "KRW",
    "order_type": "MARKET",
    "log_to_stdout": true,
    "minor_version": "v2.1.0"
  },
  "buy_targets": {
    "BTC": 20000,
    "ETH": 10000
  }
}
```

## 로컬 실행

`.env.json` 사용(기본):

```bash
npm run dev
```

또는 환경변수 직접 주입:

```bash
export APP_CONFIG_JSON='{"exchange":{"access_token":"...","secret_key":"..."},"discord":{"webhook_url":"https://discord.com/api/webhooks/..."},"runtime":{"is_active":true,"quote_currency":"KRW","log_to_stdout":true,"minor_version":"v2.1.0"},"buy_targets":{"BTC":20000,"ETH":10000}}'
npm run dev
```

빌드 후 실행:

```bash
npm run start
```

## Discord 웹훅 단독 테스트

디스코드 로거만 따로 검증할 때 사용합니다.

```bash
export DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..."
npm run discord:test -- "로거 단독 테스트 메시지"
```

메시지를 생략하면 기본 테스트 메시지를 전송합니다.

## Mock API 테스트 (DI)

타입스크립트 인터페이스 기반 DI와 Configuration 분리로 Coinone 모의 구현체를 주입해 메시지 포맷을 검증할 수 있습니다.

```bash
npm run dev:mock
```

- `mock.config.json`을 사용해 실제 API 호출 없이 실행됩니다.
- 필요하면 `mock.config.json`의 `buy_targets`, `runtime.minor_version` 값을 조정해 메시지를 테스트할 수 있습니다.

## GitHub Actions

워크플로우는 `.github/workflows/schedule.yml`에서 실행되며, 아래 시크릿만 필요합니다.

- `APP_CONFIG_JSON`

## 에러 처리

주요 Coinone 에러코드(`error_code`)를 메시지로 매핑해서 로그에 출력합니다.

- `103`: 잔고 부족
- `108/109`: 심볼/거래쌍 오류
- `120~123`: payload/signature/nonce 오류
- `132/133`: nonce 중복/형식 오류
- `165`: 시장가 매수 amount 누락
- `405`: 거래소 서버 오류
