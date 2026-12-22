import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";

export default function Document(props: ParentProps) {
  return (
    <html lang="ja">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" content="#f6f7f3" />
        <meta name="description" content="自分で登録した例文で練習する瞬間英作文アプリ" />
        <title>瞬間英作文 — sentence practice</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
