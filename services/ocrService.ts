
import Tesseract from 'tesseract.js';

/**
 * Performs Client-Side OCR using Tesseract.js
 */
export const runLocalOCR = async (base64Data: string): Promise<string> => {
  try {
    const imagePath = `data:image/jpeg;base64,${base64Data}`;
    const result = await Tesseract.recognize(
      imagePath,
      'eng',
      { 
        // Removed restrictive whitelist to allow better detection of dirty/scanned text
      }
    );
    return result.data.text;
  } catch (error) {
    console.error("Local OCR Error:", error);
    throw new Error("Failed to scan document locally.");
  }
};

/**
 * Advanced Parser for Voter Lists from Raw OCR Text.
 * Uses a "Block Detection" strategy rather than simple splitting.
 */
export const parseRawOCRToTable = (rawText: string): string => {
  const rows: string[] = [];
  let sNoCounter = 1;

  // 1. Pre-process: Fix common OCR character confusion
  let cleanText = rawText
    .replace(/\n/g, " ") // Flatten newlines to space for easier searching
    .replace(/\s+/g, " "); // Collapse multiple spaces

  // Fix label typos
  cleanText = cleanText
    .replace(/(Nane|Narne|Mame|Home)\s*[:;-]/gi, " Name:")
    .replace(/Fathers\s*Name\s*[:;-]/gi, " Father's Name:")
    .replace(/Husbands\s*Name\s*[:;-]/gi, " Husband's Name:")
    .replace(/Mothers\s*Name\s*[:;-]/gi, " Mother's Name:")
    .replace(/House\s*(Number|No)\s*[:;-]/gi, " House Number:")
    .replace(/Age\s*[:;-]/gi, " Age:")
    .replace(/Gender\s*[:;-]/gi, " Gender:");

  // 2. Regex Strategy: Find "Voter Blocks"
  // We split by "Name:" but retain the delimiter to process each chunk
  const parts = cleanText.split(/Name\s*:/i);

  // The first part is garbage before the first name.
  // Subsequent parts start with the Name value.
  // We need to look at the END of the previous part to find the ID for the CURRENT part.
  
  for (let i = 1; i < parts.length; i++) {
    const currentPart = parts[i]; // Contains Name, Father, House, Age...
    const previousPart = parts[i-1]; // Contains the ID for this currentPart at its very end

    // --- Extract ID from the previous chunk's tail ---
    // Look for pattern XXX1234567 or XXX/123/123 near the end of string
    const idRegex = /([A-Z]{3}[O0-9]{7})|([A-Z]{3}\/\d+\/\d+)/i;
    // We look at the last 40 chars of previous part
    const prevTail = previousPart.slice(-40); 
    const idMatch = prevTail.match(idRegex);
    
    let id = "Unknown";
    if (idMatch) {
        id = idMatch[0].replace(/\s/g, '').toUpperCase();
        // Fix common ID OCR typos: 'O' -> '0' in the numeric part of XXX1234567
        if (id.length === 10 && !id.includes('/')) {
             const prefix = id.substring(0, 3);
             const suffix = id.substring(3).replace(/O/g, '0');
             id = prefix + suffix;
        }
    }

    // --- Extract Name ---
    // The Name is at the very start of currentPart until the next keyword
    const nameEndIndex = currentPart.search(/(Father|Husband|Mother|House|Age|Gender)/i);
    let name = "Unknown";
    if (nameEndIndex !== -1) {
        name = currentPart.substring(0, nameEndIndex).trim();
    } else {
        name = currentPart.substring(0, 20).trim();
    }
    name = name.replace(/[|:;]/g, '').trim();

    // --- Extract Guardian ---
    let guardian = "-";
    if (currentPart.match(/Father's Name/i)) {
        const m = currentPart.match(/Father's Name\s*[:;-]?\s*([^:]+?)(?=\s*(House|Age|Gender))/i);
        if (m) guardian = m[1].trim() + " (Father)";
    } else if (currentPart.match(/Husband's Name/i)) {
        const m = currentPart.match(/Husband's Name\s*[:;-]?\s*([^:]+?)(?=\s*(House|Age|Gender))/i);
        if (m) guardian = m[1].trim() + " (Husband)";
    } else if (currentPart.match(/Mother's Name/i)) {
        const m = currentPart.match(/Mother's Name\s*[:;-]?\s*([^:]+?)(?=\s*(House|Age|Gender))/i);
        if (m) guardian = m[1].trim() + " (Mother)";
    }

    // --- Extract Address ---
    const addrMatch = currentPart.match(/House Number\s*[:;-]?\s*([^:]+?)(?=\s*(Age|Gender))/i);
    let address = addrMatch ? addrMatch[1].trim() : "-";
    address = address.replace(/[|]/g, '');

    // --- Extract Age ---
    const ageMatch = currentPart.match(/Age\s*[:;-]?\s*(\d+)/i);
    const age = ageMatch ? ageMatch[1] : "-";

    // --- Extract Gender ---
    const genderMatch = currentPart.match(/Gender\s*[:;-]?\s*(Male|Female)/i);
    const gender = genderMatch ? genderMatch[1] : "-";

    // --- Status ---
    const isDeleted = /deleted|deteled/i.test(currentPart.substring(0, 100)); // Check nearby text
    const voteStatus = isDeleted ? "**Deleted**" : "Valid";

    rows.push(`| ${sNoCounter++}* | ${id} | ${name} | ${guardian} | ${address} | ${age} | ${gender} | Available | ${voteStatus} |`);
  }

  if (rows.length === 0) {
     return `### Raw Scan Output (Parsing Failed)\n\nCould not structure data. Raw OCR:\n\n\`\`\`text\n${rawText.substring(0, 500)}...\n\`\`\``;
  }

  return rows.join('\n');
};
