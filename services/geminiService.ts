
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";

// Initialize the Gemini API client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Switched to Flash for significantly faster image processing speeds
const MODEL_NAME = 'gemini-2.5-flash';

export const VOTER_TABLE_HEADER = `
| S.No | ID | Name | Guardian Name | Address | Age | Gender | Photo | Vote Status |
|:---:|:---|:---|:---|:---|:---:|:---:|:---:|:---:|
`;

export const VOTER_LIST_HEADER_PROMPT = `
    Analyze this Voter List document header. 
    Extract ONLY the following two fields:
    1. "Assembly Constituency No and Name"
    2. "Section No and Name" or "Part Number"

    Return the output strictly in this Markdown format:
    ### Document Details
    **Assembly Constituency:** [Extracted Value]
    **Part No/Section:** [Extracted Value]
    
    Do not extract anything else.
`;

export const VOTER_LIST_ENTRIES_PROMPT = `
    You are a specialized Data Entry AI. Your task is to extract voter details from this image into a structured table.
    
    The image contains a grid of voter boxes. Each box contains:
    - S.No (Top left)
    - ID Number (Top right, e.g., SQX...)
    - Name
    - Father's/Husband's/Mother's Name (Guardian)
    - House Number
    - Age
    - Gender
    - Photo availability status
    - "DELETED" stamp (sometimes overlaid on the box)

    **Output Requirement:**
    Generate ONLY Markdown table rows corresponding to the voters on this page. 
    Do NOT output the table headers. 
    Do NOT output any conversational text.
    Ensure every visible entry is extracted.

    **Columns:**
    | S.No | ID | Name | Guardian Name | Address | Age | Gender | Photo | Vote Status |

    **Rules:**
    1. **Guardian Name**: Extract the name found next to "Fathers Name", "Husbands Name", etc. Include the relationship in brackets if possible, e.g., "Raja (Father)".
    2. **Vote Status**: Look carefully for a "DELETED" or "S" stamp across the box. 
       - If a "DELETED" stamp is visible, set status to **Deleted**. 
       - Otherwise, set status to **Valid**.
    3. **Address**: Extract 'House Number'.
    4. **Photo**: Extract 'Available' or 'Not Available'.

    Output Format Example:
    | 1 | ABX123456 | John Doe | Smith Doe (Father) | 12-34/A | 35 | Male | Available | Valid |
    | 2 | ABX987654 | Jane Doe | John Doe (Husband) | 12-34/A | 32 | Female | Available | **Deleted** |
`;

/**
 * Generic extraction for single images or fallback
 */
export const extractTextWithGemini = async (
  base64Data: string,
  mimeType: string
): Promise<string> => {
  return runGemini(base64Data, mimeType, `
    You are an advanced OCR engine. Extract all text from this document with high fidelity.
    Format the output in clean Markdown. preserve headers and lists.
  `);
};

/**
 * Special extractor for Page 1: Assembly and Part details
 */
export const extractVoterListHeader = async (
  base64Data: string
): Promise<string> => {
  return runGemini(base64Data, 'image/jpeg', VOTER_LIST_HEADER_PROMPT);
};

/**
 * Special extractor for Voter List Pages: Tabular Data
 */
export const extractVoterListEntries = async (
  base64Data: string
): Promise<string> => {
  return runGemini(base64Data, 'image/jpeg', VOTER_LIST_ENTRIES_PROMPT);
};

// Helper to run the request
async function runGemini(base64: string, mimeType: string, prompt: string): Promise<string> {
  // Note: Ensure process.env.API_KEY is available in your environment
  if (!process.env.API_KEY) {
      throw new Error("Gemini API Key is missing.");
  }

  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          { inlineData: { mimeType: mimeType, data: base64 } },
          { text: prompt },
        ],
      },
      config: {
        temperature: 0.1,
        // Ensure we don't spend tokens on 'thinking' for this mechanical task
        thinkingConfig: { thinkingBudget: 0 } 
      },
    });

    if (response.text) {
      let text = response.text.trim();
      // Clean up potential markdown code blocks
      if (text.startsWith('```markdown')) text = text.replace(/^```markdown\n/, '').replace(/\n```$/, '');
      else if (text.startsWith('```')) text = text.replace(/^```\n/, '').replace(/\n```$/, '');
      
      // Clean up generic table headers if the model accidentally included them despite instructions
      const headerRegex = /\|.*?S\.No.*?\|.*?ID.*?\|\n\|.*?---.*?\|\n/i;
      text = text.replace(headerRegex, '');
      
      return text;
    }
    return "";
  } catch (error: any) {
    console.error("Gemini Analysis Error:", error);
    const msg = error.message || "";
    // Catch all variation of rate limit errors
    if (msg.includes("429") || msg.includes("exhausted") || msg.includes("Quota") || msg.includes("limit")) {
        throw new Error("429");
    }
    throw new Error(msg || "Failed to analyze the document.");
  }
}
