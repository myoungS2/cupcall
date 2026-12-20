import type { NextConfig } from "next";

// 모든 응답에 붙이는 보안 헤더.
// 스크립트 출처를 제한하는 CSP 는 Next 인라인 스크립트에 nonce 가 필요해 여기서는 넣지 않는다.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  // 다른 사이트가 이 앱을 프레임에 넣지 못하게, <base>·플러그인 삽입도 막는다
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  // 통화에 쓰는 카메라·마이크·화면 공유는 이 사이트에만 허용하고, 안 쓰는 기능은 끈다
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // 서비스 워커는 고치면 바로 퍼지도록 캐시하지 않는다
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  // 모든 화면이 로그인한 사용자별 데이터라 미리 렌더할 부분이 없다 → 요청 시점 렌더링
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
