import os
from groq import Groq

# import ollama

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# def generate_answer(prompt: str):
#     response = ollama.chat(
#         model="llama3.2:1b",
#         messages=[
#             {
#                 "role": "user",
#                 "content": prompt
#             }
#         ]
        
#     )
    
#     return response["message"]["content"]


def generate_answer(prompt: str):
    response = client.chat.completions.create(
    model=os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
    messages=[{"role": "user", "content": prompt}],
    temperature=0.2,
    )
    return response.choices[0].message.content

def generate_answer_stream(prompt: str):
    """Yield the answer text in pieces as Groq generates it."""
    stream = client.chat.completions.create(
    model=os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
    messages=[{"role": "user", "content": prompt}],
    temperature=0.2,
    stream=True,
    )
    for chunk in stream:
        if chunk.choices and chunk.choices[0].delta.content:
            yield chunk.choices[0].delta.content


def transcribe_audio(audio: bytes, filename: str):
    """Speech to text with Whisper on Groq."""
    result = client.audio.transcriptions.create(
        file=(filename, audio),
        model=os.getenv("GROQ_TRANSCRIBE_MODEL", "whisper-large-v3-turbo"),
        response_format="json",
    )
    return result.text.strip()
