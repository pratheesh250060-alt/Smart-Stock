import { GoogleGenAI } from "@google/genai";

// Function to ask Gemini questions
export async function askGemini(prompt) {
  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("Please enter a valid question.");
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Gemini AI is not configured. Set GEMINI_API_KEY on the server.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt.trim(),
    });
    return response.text;
  } catch (error) {
    console.error("Gemini Error:", error.message);
    throw error;
  }
}
