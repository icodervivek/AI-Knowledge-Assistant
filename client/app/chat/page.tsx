"use client";

import dynamic from "next/dynamic";

// Rendered client-only so saved chat history can be read on first render
const ChatApp = dynamic(() => import("../components/ChatApp"), {
  ssr: false,
  loading: () => <div className="h-dvh bg-canvas" />,
});

export default function ChatPage() {
  return <ChatApp />;
}
