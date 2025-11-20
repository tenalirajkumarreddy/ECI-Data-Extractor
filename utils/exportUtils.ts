
/**
 * Parses the extracted markdown content and triggers a CSV download.
 * 
 * Expected Format:
 * ### Document Details
 * **Assembly Constituency:** ...
 * **Part No/Section:** ...
 * 
 * | Header | Header | ...
 * | Row | Row | ...
 */
export const downloadAsCSV = (markdownContent: string) => {
  const lines = markdownContent.split('\n');
  const csvRows: string[][] = [];

  let assemblyVal = "Unknown";
  let partVal = "Unknown";

  // 1. Extract Metadata
  const assemblyMatch = markdownContent.match(/\*\*Assembly Constituency:\*\*\s*(.*)/i);
  const partMatch = markdownContent.match(/\*\*Part No\/Section:\*\*\s*(.*)/i);

  if (assemblyMatch && assemblyMatch[1]) {
      assemblyVal = assemblyMatch[1].trim();
      csvRows.push(["Assembly Constituency", assemblyVal]);
  }
  if (partMatch && partMatch[1]) {
      partVal = partMatch[1].trim();
      csvRows.push(["Part No/Section", partVal]);
  }

  // Add a spacer row
  csvRows.push([]);

  // 2. Extract Table Data
  // We look for lines that start and end with |
  lines.forEach(line => {
      const trimmedLine = line.trim();
      if (trimmedLine.startsWith('|') && trimmedLine.endsWith('|')) {
          // Check if it's a separator line (contains ---)
          if (trimmedLine.includes('---')) return;

          // Split by pipe, filter out the empty start/end from split
          const cells = trimmedLine
              .split('|')
              .map(cell => cell.trim())
              .filter((val, index, arr) => {
                  // Filter out the first and last empty elements created by | at edges
                  if (index === 0 && val === '') return false;
                  if (index === arr.length - 1 && val === '') return false;
                  return true;
              });
          
          // Escape quotes for CSV validity
          const csvCells = cells.map(cell => {
              const safeCell = cell.replace(/"/g, '""'); // Double quotes
              return `"${safeCell}"`;
          });

          if (csvCells.length > 0) {
              csvRows.push(csvCells);
          }
      }
  });

  // 3. Convert to CSV String
  const csvContent = csvRows.map(e => e.join(",")).join("\n");

  // 4. Create Blob and Download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  
  // Generate filename
  const safeAssembly = assemblyVal.replace(/[^a-z0-9]/gi, '_').substring(0, 20);
  const safePart = partVal.replace(/[^a-z0-9]/gi, '_').substring(0, 20);
  const filename = `VoterList_${safeAssembly}_${safePart}.csv`;

  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
