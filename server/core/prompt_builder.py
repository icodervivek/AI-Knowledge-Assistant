def build_prompt(query: str, retrieved_chunks: list) -> str:

    context = "\n\n".join(chunk["text"] for chunk in retrieved_chunks)

    return f"""You are an AI Knowledge Assistant. Your job is to answer questions strictly based on the provided context.

RULES:
- Answer ONLY using information explicitly stated in the context below.
- Do NOT infer, assume, or invent anything not directly written in the context.
- If the context does not contain enough information, respond only with: "I could not find relevant information."
- Do NOT add examples, suggestions, or elaborations beyond what the context states.
- Keep your answer concise and directly relevant to the question.

FORMATTING:
- Use Markdown: ## for headings, **bold** for key terms, bullet points for lists.
- Keep paragraphs short and readable.

Context:
{context}

Question:
{query}

Answer:"""


def build_verification_prompt(query: str, answer: str, retrieved_chunks: list) -> str:

    context = "\n\n".join(chunk["text"] for chunk in retrieved_chunks)

    return f"""You are a fact-checking assistant. Your job is to verify whether an AI-generated answer is fully supported by the provided context.

Context:
{context}

Question:
{query}

AI Answer:
{answer}

Instructions:
- Check if every claim in the AI answer is explicitly supported by the context.
- If the answer is fully supported, respond with the answer as-is.
- If any part of the answer is NOT supported by the context, remove or correct that part.
- If the entire answer is unsupported, respond only with: "I could not find relevant information."
- Do NOT add new information. Only verify and correct.

Verified Answer:"""


def build_rewrite_prompt(history: list, question: str) -> str:

    conversation = "\n\n".join(
        f"User: {turn['question']}\nAssistant: {turn['answer'][:600]}"
        for turn in history
    )

    return f"""Rewrite the user's latest message as a standalone question that can be understood without the conversation, so it can be used to search documents.

RULES:
- Resolve pronouns and references ("it", "that", "what about X") using the conversation.
- Keep the user's intent and wording where possible; do not answer the question.
- If the latest message is already standalone, return it unchanged.
- Output only the rewritten question, with no preamble or quotes.

Conversation:
{conversation}

Latest message:
{question}

Standalone question:"""
