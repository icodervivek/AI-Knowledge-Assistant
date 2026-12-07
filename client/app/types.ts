export type MessageStatus = "pending" | "streaming" | "done" | "error";

// A retrieved passage and the file it came from
export type Passage = { source: string; text: string };

export type Message = {
  id: string;
  question: string;
  answer: string;
  citations: string[];
  retrievedChunks?: string[];
  passages?: Passage[];
  latencyMs?: number;
  status: MessageStatus;
  error?: string;
  // Pipeline step while waiting for the first words of the answer
  stage?: "rewriting" | "searching" | "drafting" | "verifying";
  // The follow-up rewritten as a standalone question, when it differs
  standaloneQuestion?: string;
  stopped?: boolean;
};

// A document stored on the server (from GET /documents)
export type StoredDoc = {
  name: string;
  origin: "upload" | "sample" | "unassigned";
  size_bytes: number;
  uploaded_at: string;
  chunks: number;
};

// An upload still in flight, or one that failed, shown above the stored list
export type PendingUpload = {
  id: string;
  name: string;
  status: "uploading" | "error";
  error?: string;
};

// A saved conversation in the history list (from GET /chats)
export type ChatSummary = {
  id: string;
  title: string;
  created_at: string | null;
  updated_at: string | null;
  message_count: number;
  preview: string;
};

// A personal access token as listed in the app (the secret itself is shown only once)
export type AccessToken = {
  id: string;
  name: string;
  hint: string;
  created_at: string;
  last_used_at: string | null;
};

// How MCP clients on this machine launch the server
export type McpInfo = { command: string; script: string; api_url: string };
