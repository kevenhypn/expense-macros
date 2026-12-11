import type { PropsWithChildren } from "react";
import { ScrollViewStyleReset } from "expo-router/html";

export default function Html({ children }: PropsWithChildren) {
  return <html lang="en">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content="Expense Macros" />
      <meta name="theme-color" content="#101213" />
      <meta name="description" content="A daily money tracker. Set a monthly plan, get a daily spending target, and log as you go." />
      <ScrollViewStyleReset />
    </head>
    <body>{children}</body>
  </html>;
}
