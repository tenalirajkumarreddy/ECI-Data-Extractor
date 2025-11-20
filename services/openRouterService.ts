
import { VOTER_LIST_ENTRIES_PROMPT, VOTER_LIST_HEADER_PROMPT } from "./geminiService";

/**
 * Generic handler for OpenRouter API calls.
 * OpenRouter uses an OpenAI-compatible API structure.
 */
async function callOpenRouter(
  apiKey: string,
  model: string,
  base64Image: string,
  prompt: string
): Promise<string> {
  if (!apiKey) throw new Error("OpenRouter API Key is missing.");
  if (!model) throw new Error("OpenRouter Model ID is missing.");

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "HTTP-Referer": window.location.origin, 
      "X-Title": "DocuExtract AI",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`
              }
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    console.error("OpenRouter Error", errData);
    throw new Error(errData.error?.message || `OpenRouter API Error: ${response.status}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || "";
  
  // Clean markdown blocks if present
  let clean = content.trim();
  if (clean.startsWith('```markdown')) clean = clean.replace(/^```markdown\n/, '').replace(/\n```$/, '');
  else if (clean.startsWith('```')) clean = clean.replace(/^```\n/, '').replace(/\n```$/, '');
  
  // Clean generic headers
  const headerRegex = /\|.*?S\.No.*?\|.*?ID.*?\|\n\|.*?---.*?\|\n/i;
  clean = clean.replace(headerRegex, '');

  return clean;
}

export const extractVoterListHeaderWithOpenRouter = async (
  apiKey: string,
  model: string,
  base64Data: string
): Promise<string> => {
  return callOpenRouter(apiKey, model, base64Data, VOTER_LIST_HEADER_PROMPT);
};

export const extractVoterListEntriesWithOpenRouter = async (
  apiKey: string,
  model: string,
  base64Data: string
): Promise<string> => {
  return callOpenRouter(apiKey, model, base64Data, VOTER_LIST_ENTRIES_PROMPT);
};

export const extractTextWithOpenRouter = async (
    apiKey: string,
    model: string,
    base64Data: string
  ): Promise<string> => {
    return callOpenRouter(apiKey, model, base64Data, `
        You are an advanced OCR engine. Extract all text from this document with high fidelity.
        Format the output in clean Markdown, preserving headers and lists.
    `);
  };

export const testOpenRouterConnection = async (
  apiKey: string,
  model: string
): Promise<boolean> => {
  if (!apiKey) throw new Error("API Key is missing.");
  
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer": window.location.origin,
          "X-Title": "DocuExtract AI",
          "Content-Type": "application/json"
      },
      body: JSON.stringify({
          model: model,
          messages: [{ role: "user", content: "Test connection" }],
          max_tokens: 1
      })
  });

  if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error?.message || `OpenRouter connection failed: ${response.status}`);
  }

  return true;
};
