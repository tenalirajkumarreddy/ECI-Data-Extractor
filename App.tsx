
import React, { useState, useRef, useEffect } from 'react';
import { 
  ScanLine, 
  Loader2, 
  Copy, 
  RefreshCw, 
  Trash2, 
  Wand2, 
  FileText, 
  AlertCircle,
  Image as ImageIcon,
  Layers,
  Settings2,
  Download,
  Check,
  Zap,
  Clock,
  Cpu,
  BrainCircuit,
  Globe,
  Wifi,
  WifiOff,
  PauseCircle,
  PlayCircle,
  Eye,
  List
} from 'lucide-react';
import FileUploader from './components/FileUploader';
import { extractTextWithGemini, extractVoterListHeader, extractVoterListEntries, VOTER_TABLE_HEADER } from './services/geminiService';
import { extractTextWithOpenRouter, extractVoterListHeaderWithOpenRouter, extractVoterListEntriesWithOpenRouter, testOpenRouterConnection } from './services/openRouterService';
import { runLocalOCR, parseRawOCRToTable } from './services/ocrService';
import { enhanceImageForOCR, enhanceImageFromUrl, fileToBase64 } from './utils/imageProcessing';
import { PdfProcessor } from './utils/pdfUtils';
import { downloadAsCSV } from './utils/exportUtils';
import { ProcessingStatus, FileData, ProcessingProgress } from './types';
import MarkdownRenderer from './components/MarkdownRenderer';

type ExtractionMode = 'cloud' | 'local' | 'openrouter';
type ViewMode = 'live' | 'full';

const App: React.FC = () => {
  const [status, setStatus] = useState<ProcessingStatus>(ProcessingStatus.IDLE);
  const [fileData, setFileData] = useState<FileData | null>(null);
  
  // Data State
  const [fullExtractedText, setFullExtractedText] = useState<string>('');
  const [lastPageText, setLastPageText] = useState<string>(''); // For Live View optimization
  const [viewMode, setViewMode] = useState<ViewMode>('live');

  const [shouldEnhance, setShouldEnhance] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  
  // Config state
  const [skipStart, setSkipStart] = useState<number>(0);
  const [skipEnd, setSkipEnd] = useState<number>(0);
  const [totalPdfPages, setTotalPdfPages] = useState<number>(0);
  const [isFastMode, setIsFastMode] = useState<boolean>(false); 
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('cloud');

  // OpenRouter Config
  const [openRouterKey, setOpenRouterKey] = useState<string>('');
  const [openRouterModel, setOpenRouterModel] = useState<string>('google/gemini-2.0-flash-lite-preview-02-05:free');
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  // UI State
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const stopSignal = useRef<boolean>(false);

  const handleFileSelect = async (file: File) => {
    resetState();
    let preview = '';
    if (file.type.startsWith('image/')) {
      preview = URL.createObjectURL(file);
    }
    
    setFileData({
      file,
      previewUrl: preview,
      base64: '', 
      mimeType: file.type
    });

    if (file.type === 'application/pdf') {
      generatePdfPreview(file);
    }
  };

  const generatePdfPreview = async (file: File) => {
    try {
      const processor = new PdfProcessor();
      const numPages = await processor.load(file);
      setTotalPdfPages(numPages);
      const image = await processor.getPageAsImage(1, 1.5);
      setFileData(current => {
        if (current && current.file === file) {
          return { ...current, previewUrl: image };
        }
        return current;
      });
    } catch (e) {
      console.error("Failed to generate PDF preview", e);
    }
  };

  const handleTestConnection = async () => {
    if (!openRouterKey) {
        setErrorMessage("Enter API Key first");
        return;
    }
    setTestStatus('testing');
    try {
        await testOpenRouterConnection(openRouterKey, openRouterModel);
        setTestStatus('success');
        setTimeout(() => setTestStatus('idle'), 3000);
    } catch (e: any) {
        console.error(e);
        setTestStatus('error');
        setErrorMessage(e.message || "Connection failed");
        setTimeout(() => setTestStatus('idle'), 3000);
    }
  };

  const processFile = async () => {
    if (!fileData) return;
    stopSignal.current = false;

    // Validation for OpenRouter
    if (extractionMode === 'openrouter' && !openRouterKey) {
        setErrorMessage("Please enter your OpenRouter API Key.");
        setStatus(ProcessingStatus.ERROR);
        return;
    }

    setErrorMessage('');
    setFullExtractedText('');
    setLastPageText('');
    setViewMode('live'); // Switch to live mode to prevent render lag
    
    try {
      const isPdf = fileData.file.type === 'application/pdf';
      if (isPdf) {
        await processPdfDocument(fileData.file);
      } else {
        await processSingleImage(fileData.file);
      }
      setStatus(ProcessingStatus.COMPLETED);
      setViewMode('full'); // Auto switch to full view when done
    } catch (err: any) {
      console.error(err);
      setStatus(ProcessingStatus.ERROR);
      setErrorMessage(err.message || "An unknown error occurred during processing.");
    }
  };

  const processSingleImage = async (file: File) => {
    let finalBase64 = '';

    if (shouldEnhance) {
      setStatus(ProcessingStatus.ENHANCING);
      setProgress({ currentPage: 1, totalPages: 1, statusMessage: "Enhancing image quality..." });
      const enhancedDataUrl = await enhanceImageForOCR(file);
      setFileData(prev => prev ? { ...prev, previewUrl: enhancedDataUrl } : null);
      finalBase64 = enhancedDataUrl.split(',')[1];
    } else {
      setStatus(ProcessingStatus.ENHANCING); 
      const rawDataUrl = await fileToBase64(file);
      finalBase64 = rawDataUrl.split(',')[1];
    }

    setStatus(ProcessingStatus.ANALYZING);
    
    let text = "";
    if (extractionMode === 'cloud') {
        setProgress({ currentPage: 1, totalPages: 1, statusMessage: "Extracting text with Gemini..." });
        text = await extractTextWithGemini(finalBase64, file.type);
    } else if (extractionMode === 'openrouter') {
        setProgress({ currentPage: 1, totalPages: 1, statusMessage: `Extracting with ${openRouterModel}...` });
        text = await extractTextWithOpenRouter(openRouterKey, openRouterModel, finalBase64);
    } else {
        setProgress({ currentPage: 1, totalPages: 1, statusMessage: "Scanning locally (Tesseract)..." });
        const rawText = await runLocalOCR(finalBase64);
        text = parseRawOCRToTable(rawText);
    }
    setFullExtractedText(text);
    setLastPageText(text);
  };

  const smartDelay = async (ms: number, onTick: (remainingMs: number) => void) => {
    let remaining = ms;
    const step = 1000;
    while (remaining > 0) {
      if (stopSignal.current) throw new Error("Process Stopped by User");
      onTick(remaining);
      await new Promise(resolve => setTimeout(resolve, step));
      remaining -= step;
    }
  };

  const processPdfDocument = async (file: File) => {
    const pdfProcessor = new PdfProcessor();
    setStatus(ProcessingStatus.ENHANCING);
    setProgress({ currentPage: 0, totalPages: 0, statusMessage: "Initializing PDF..." });

    const numPages = await pdfProcessor.load(file);
    if (numPages === 0) throw new Error("PDF has 0 pages.");

    setProgress({ currentPage: 0, totalPages: numPages, statusMessage: `Found ${numPages} pages` });

    // Initialize buffer with Header
    let bufferText = VOTER_TABLE_HEADER;
    setFullExtractedText(bufferText);

    // --- Process Page 1 (Header Info) ---
    // Always process page 1 first for metadata
    try {
      await processPage(1, numPages, pdfProcessor, async (base64) => {
        if (stopSignal.current) return;
        setProgress({ currentPage: 1, totalPages: numPages, statusMessage: `Extracting Header (Page 1)...` });
        
        let headerText = "";
        if (extractionMode === 'cloud') {
            headerText = await extractVoterListHeader(base64);
        } else if (extractionMode === 'openrouter') {
            headerText = await extractVoterListHeaderWithOpenRouter(openRouterKey, openRouterModel, base64);
        } else {
             headerText = "### Document Details (Local Mode)\n**Note:** Header extraction requires AI.\n\n";
        }
        
        bufferText = headerText + "\n\n" + bufferText;
        setFullExtractedText(bufferText);
        setLastPageText(headerText); // Live view update
      });
    } catch (e: any) {
      console.error("Failed to process page 1", e);
      if(e.message.includes("Stopped")) return;
    }

    // --- BATCH PROCESSING SETUP ---
    const BATCH_SIZE = 10;
    const startProcessingIndex = 1 + skipStart + 1; 
    const endProcessingIndex = numPages - skipEnd;
    
    // Calculate total batches for display
    const totalPagesToProcess = endProcessingIndex - startProcessingIndex + 1;
    const totalBatches = Math.ceil(totalPagesToProcess / BATCH_SIZE);

    // RATE LIMIT MANAGEMENT
    // Standard Delay: 5s (12 RPM max). 
    // Safe Mode: 10s if we are hitting limits.
    const STANDARD_DELAY = extractionMode === 'local' ? 0 : (isFastMode ? 2000 : 5000); 
    const BATCH_COOLDOWN = 20000; // 20s forced break after every batch

    let processedCount = 0;

    for (let i = startProcessingIndex; i <= endProcessingIndex; i++) {
      if (stopSignal.current) break;

      // Calculate current batch number
      const currentBatch = Math.ceil((processedCount + 1) / BATCH_SIZE);

      let success = false;
      let retries = 0;
      const maxRetries = 20; // High retry count for Free Tier resilience

      while (!success && retries < maxRetries) {
        if (stopSignal.current) break;
        try {
          await processPage(i, numPages, pdfProcessor, async (base64) => {
            
            const msg = extractionMode === 'local' 
                ? `[Batch ${currentBatch}/${totalBatches}] Scanning page ${i}...`
                : `[Batch ${currentBatch}/${totalBatches}] Extracting page ${i}...`;
            
            setProgress({ currentPage: i, totalPages: numPages, statusMessage: msg });
            
            let pageRows = "";
            if (extractionMode === 'cloud') {
                pageRows = await extractVoterListEntries(base64);
            } else if (extractionMode === 'openrouter') {
                pageRows = await extractVoterListEntriesWithOpenRouter(openRouterKey, openRouterModel, base64);
            } else {
                const raw = await runLocalOCR(base64);
                pageRows = parseRawOCRToTable(raw);
            }

            if (pageRows.trim()) {
                bufferText += pageRows + "\n";
                setFullExtractedText(bufferText); // Update backend buffer
                setLastPageText(pageRows); // Update Live View
            }
          });
          success = true;
        } catch (e: any) {
            // RATE LIMIT HANDLING
            const isRateLimit = e.message.includes("429") || 
                                e.message.includes("limit") || 
                                e.message.includes("exhausted") ||
                                e.message.includes("Quota");
                                
            if ((extractionMode === 'cloud' || extractionMode === 'openrouter') && isRateLimit) {
              retries++;
              const waitTime = 60000; // 60 seconds cooldown required by Google
              await smartDelay(waitTime, (rem) => {
                 setProgress({ 
                    currentPage: i, 
                    totalPages: numPages, 
                    statusMessage: `Rate Limit Hit (Page ${i}). Resuming in ${Math.ceil(rem/1000)}s...` 
                  });
              });
            } else if (e.message.includes("Stopped")) {
                break;
            } else {
              console.error(`Error on page ${i}`, e);
              bufferText += `| - | ERROR | Failed Page ${i} - ${e.message.slice(0, 20)}... | - | - | - | - | - | - |\n`;
              setFullExtractedText(bufferText);
              success = true; // Skip failing page
            }
        }
      }

      processedCount++;

      // --- BATCH COOLDOWN LOGIC ---
      // If we completed a batch and it's not the last page
      if (processedCount % BATCH_SIZE === 0 && i < endProcessingIndex && extractionMode !== 'local') {
           await smartDelay(BATCH_COOLDOWN, (remaining) => {
              setProgress({ 
                currentPage: i, 
                totalPages: numPages, 
                statusMessage: `Batch ${currentBatch} Complete. Cooling down for ${Math.ceil(remaining/1000)}s before Batch ${currentBatch + 1}...` 
              });
            });
      } else if (i < endProcessingIndex && STANDARD_DELAY > 0 && !stopSignal.current) {
        // Standard Pacing within a batch
        await smartDelay(STANDARD_DELAY, (remaining) => {
          setProgress({ 
            currentPage: i, 
            totalPages: numPages, 
            statusMessage: `Next page in ${Math.ceil(remaining/1000)}s...` 
          });
        });
      }
    }
  };

  const processPage = async (
    pageNum: number, 
    total: number, 
    processor: PdfProcessor, 
    processCallback: (base64: string) => Promise<void>
  ) => {
    setStatus(ProcessingStatus.ENHANCING);
    
    // Local mode needs higher res
    const scale = extractionMode === 'local' ? 2.5 : 1.5; 
    
    const pageImageBase64 = await processor.getPageAsImage(pageNum, scale);
    setFileData(prev => prev ? { ...prev, previewUrl: pageImageBase64 } : null);

    let finalBase64 = pageImageBase64.split(',')[1];
    if (shouldEnhance) {
        // Tiny UI breathing room
        await new Promise(resolve => setTimeout(resolve, 20)); 
        const enhancedDataUrl = await enhanceImageFromUrl(pageImageBase64);
        setFileData(prev => prev ? { ...prev, previewUrl: enhancedDataUrl } : null);
        finalBase64 = enhancedDataUrl.split(',')[1];
    }

    setStatus(ProcessingStatus.ANALYZING);
    await processCallback(finalBase64);
  };

  const resetState = () => {
    stopSignal.current = true;
    setFileData(null);
    setFullExtractedText('');
    setLastPageText('');
    setStatus(ProcessingStatus.IDLE);
    setErrorMessage('');
    setProgress(null);
    setSkipStart(0);
    setSkipEnd(0);
    setTotalPdfPages(0);
    setIsCopied(false);
    setViewMode('live');
  };

  const handleCopy = () => {
    if (fullExtractedText) {
      navigator.clipboard.writeText(fullExtractedText);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleExport = () => {
    if (fullExtractedText) downloadAsCSV(fullExtractedText);
  };

  const isImage = fileData?.file.type.startsWith('image/');
  const isPdf = fileData?.file.type === 'application/pdf';

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-12">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-indigo-600 cursor-pointer" onClick={resetState}>
            <ScanLine className="w-7 h-7" />
            <span className="text-xl font-bold tracking-tight text-slate-900">DocuExtract<span className="text-indigo-600">AI</span></span>
          </div>
          
          <div className="flex items-center gap-4">
             <div className={`hidden md:flex text-xs font-medium px-3 py-1 rounded-full border items-center gap-2 
                  ${extractionMode === 'cloud' ? 'text-indigo-600 bg-indigo-50 border-indigo-200' : 
                    extractionMode === 'openrouter' ? 'text-purple-600 bg-purple-50 border-purple-200' : 
                    'text-emerald-600 bg-emerald-50 border-emerald-200'
                  }`}>
                 {extractionMode === 'cloud' && <BrainCircuit className="w-3 h-3" />}
                 {extractionMode === 'openrouter' && <Globe className="w-3 h-3" />}
                 {extractionMode === 'local' && <Cpu className="w-3 h-3" />}
                 
                 {extractionMode === 'cloud' ? 'Google Gemini (Env)' : 
                  extractionMode === 'openrouter' ? 'OpenRouter AI' : 'Local Processing'}
              </div>
              
              {(status === ProcessingStatus.ANALYZING || status === ProcessingStatus.ENHANCING) && (
                <button 
                    onClick={() => { stopSignal.current = true; setStatus(ProcessingStatus.IDLE); }}
                    className="text-xs bg-red-50 text-red-600 border border-red-200 px-3 py-1 rounded-full font-bold flex items-center gap-1 hover:bg-red-100"
                >
                    <PauseCircle className="w-3 h-3" /> STOP
                </button>
              )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-8">
        
        {!fileData && (
          <div className="text-center mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-4 tracking-tight">
              Automated Voter List <br className="hidden md:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600">Digitization</span>
            </h1>
            <p className="text-lg text-slate-500 max-w-2xl mx-auto mb-8">
              Upload a scanned PDF Voter List. Robust AI extraction with batch processing and auto-resume.
            </p>
            <FileUploader onFileSelect={handleFileSelect} />
          </div>
        )}

        {fileData && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-in fade-in zoom-in-95 duration-500">
            
            {/* Left Column: Config */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col h-full">
                
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                  <h2 className="font-semibold text-slate-700 flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-indigo-500" />
                    Configuration
                  </h2>
                  <button 
                    onClick={resetState}
                    className="text-xs text-slate-400 hover:text-red-500 flex items-center gap-1 transition-colors"
                    disabled={status === ProcessingStatus.ANALYZING || status === ProcessingStatus.ENHANCING}
                  >
                    <Trash2 className="w-3 h-3" /> Reset
                  </button>
                </div>

                {status === ProcessingStatus.IDLE && (
                <div className="space-y-4 mb-4">
                    {/* Engine Selection */}
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Processing Engine</label>
                        <div className="grid grid-cols-3 gap-2">
                            <button
                                onClick={() => setExtractionMode('cloud')}
                                className={`p-2 rounded-lg text-xs font-medium flex flex-col items-center gap-1 transition-all border ${
                                    extractionMode === 'cloud' 
                                    ? 'bg-indigo-100 text-indigo-700 border-indigo-200 shadow-sm' 
                                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <BrainCircuit className="w-4 h-4 mb-1" /> Google AI
                            </button>
                            <button
                                onClick={() => setExtractionMode('openrouter')}
                                className={`p-2 rounded-lg text-xs font-medium flex flex-col items-center gap-1 transition-all border ${
                                    extractionMode === 'openrouter' 
                                    ? 'bg-purple-100 text-purple-700 border-purple-200 shadow-sm' 
                                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <Globe className="w-4 h-4 mb-1" /> OpenRouter
                            </button>
                            <button
                                onClick={() => setExtractionMode('local')}
                                className={`p-2 rounded-lg text-xs font-medium flex flex-col items-center gap-1 transition-all border ${
                                    extractionMode === 'local' 
                                    ? 'bg-emerald-100 text-emerald-700 border-emerald-200 shadow-sm' 
                                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <Cpu className="w-4 h-4 mb-1" /> Local
                            </button>
                        </div>
                    </div>

                    {/* OpenRouter Inputs */}
                    {extractionMode === 'openrouter' && (
                        <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 animate-in slide-in-from-top-2">
                            <label className="block text-xs font-medium text-purple-800 mb-1">OpenRouter API Key</label>
                            <input 
                                type="password" 
                                value={openRouterKey}
                                onChange={(e) => setOpenRouterKey(e.target.value)}
                                placeholder="sk-or-..."
                                className="w-full border-purple-200 rounded-lg text-sm focus:ring-purple-500 focus:border-purple-500 mb-2"
                            />
                            <label className="block text-xs font-medium text-purple-800 mb-1">Model ID</label>
                            <input 
                                type="text" 
                                value={openRouterModel}
                                onChange={(e) => setOpenRouterModel(e.target.value)}
                                placeholder="google/gemini-2.0-flash-lite-preview-02-05:free"
                                className="w-full border-purple-200 rounded-lg text-sm focus:ring-purple-500 focus:border-purple-500"
                            />
                            
                            <div className="flex items-center justify-between mt-2">
                                <button 
                                    onClick={handleTestConnection}
                                    disabled={testStatus === 'testing'}
                                    className={`text-xs px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1 transition-colors ${
                                        testStatus === 'success' ? 'bg-green-100 text-green-700 border-green-200' :
                                        testStatus === 'error' ? 'bg-red-100 text-red-700 border-red-200' :
                                        'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                    }`}
                                >
                                    {testStatus === 'testing' ? <Loader2 className="w-3 h-3 animate-spin" /> :
                                     testStatus === 'success' ? <Wifi className="w-3 h-3" /> :
                                     testStatus === 'error' ? <WifiOff className="w-3 h-3" /> :
                                     <Zap className="w-3 h-3" />
                                    }
                                    {testStatus === 'testing' ? 'Testing...' : 
                                     testStatus === 'success' ? 'Connected' : 
                                     testStatus === 'error' ? 'Failed' : 'Test Connection'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* PDF Config */}
                    {isPdf && (
                      <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
                        <div className="flex items-center justify-between mb-2">
                           <div className="flex items-center gap-2 text-slate-700 font-medium text-xs uppercase tracking-wider">
                             PDF Pages ({totalPdfPages})
                           </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-500 mb-1">Skip Start</label>
                            <input 
                              type="number" min="0" value={skipStart}
                              onChange={(e) => setSkipStart(parseInt(e.target.value) || 0)}
                              className="w-full border-slate-300 rounded-lg text-sm py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-500 mb-1">Skip End</label>
                            <input 
                              type="number" min="0" value={skipEnd}
                              onChange={(e) => setSkipEnd(parseInt(e.target.value) || 0)}
                              className="w-full border-slate-300 rounded-lg text-sm py-1.5"
                            />
                          </div>
                        </div>
                        
                        {(extractionMode === 'cloud' || extractionMode === 'openrouter') && (
                            <div className="mt-2 pt-2 border-t border-slate-200">
                                <label className="flex items-center gap-2 cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    checked={isFastMode} 
                                    onChange={e => setIsFastMode(e.target.checked)}
                                    className="text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                                />
                                <span className="text-xs font-medium text-slate-600">Fast Mode (Risk of blocking)</span>
                                </label>
                                <p className="text-[10px] text-slate-400 mt-1 pl-6 leading-tight">
                                    Uncheck for Safe Mode (5s delay). 
                                </p>
                            </div>
                        )}
                      </div>
                    )}
                </div>
                )}

                {/* Preview */}
                <div className="flex-1 bg-slate-100 rounded-xl border border-slate-200 overflow-hidden relative flex items-center justify-center group min-h-[300px] max-h-[500px]">
                  {fileData.previewUrl ? (
                    <img 
                      src={fileData.previewUrl} 
                      alt="Preview" 
                      className="w-full h-full object-contain shadow-sm" 
                      style={{ filter: status === ProcessingStatus.ENHANCING ? 'contrast(1.2) brightness(1.1)' : 'none' }}
                    />
                  ) : (
                     <div className="flex flex-col items-center text-slate-400 p-8">
                        <Loader2 className="w-12 h-12 animate-spin text-indigo-300" />
                        <p className="mt-4 text-sm">Preparing Preview...</p>
                    </div>
                  )}

                  {(status === ProcessingStatus.ENHANCING || status === ProcessingStatus.ANALYZING) && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center z-20 p-6 text-center">
                       <div className="w-full max-w-[200px] bg-slate-200 rounded-full h-2 mb-4 overflow-hidden">
                         <div 
                           className={`h-2 rounded-full transition-all duration-300 ${extractionMode === 'local' ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                           style={{ width: progress && progress.totalPages > 0 ? `${(progress.currentPage / progress.totalPages) * 100}%` : '5%' }}
                         ></div>
                       </div>
                       <Loader2 className="w-8 h-8 animate-spin mb-3 text-indigo-600" />
                       <p className="text-slate-800 font-bold text-lg mb-1">{progress?.statusMessage}</p>
                       {progress && progress.totalPages > 0 && (
                         <p className="text-sm text-slate-500">Page {progress.currentPage} / {progress.totalPages}</p>
                       )}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between">
                   <label className="flex items-center gap-2 cursor-pointer select-none group">
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                        checked={shouldEnhance} onChange={(e) => setShouldEnhance(e.target.checked)} 
                        disabled={status !== ProcessingStatus.IDLE}
                      />
                      <span className="text-sm text-slate-600 group-hover:text-indigo-700 flex items-center gap-1">
                        <Wand2 className="w-3 h-3" /> Enhance Images
                      </span>
                    </label>
                  
                  {status === ProcessingStatus.IDLE && (
                    <button
                      onClick={processFile}
                      className={`px-6 py-2.5 rounded-xl font-bold shadow-lg active:scale-95 transition-all flex items-center gap-2 text-white ${
                          extractionMode === 'local' ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200' : 
                          extractionMode === 'openrouter' ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-200' : 
                          'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200'
                      }`}
                    >
                      <PlayCircle className="w-5 h-5" />
                      Start Extraction
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Results */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 h-full min-h-[600px] flex flex-col">
                
                {/* Result Header */}
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                      <h2 className="font-semibold text-slate-700 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-emerald-500" />
                        Data Output
                      </h2>
                      
                      {/* View Toggle */}
                      {fullExtractedText && (
                        <div className="flex bg-slate-100 p-1 rounded-lg">
                            <button 
                                onClick={() => setViewMode('live')}
                                className={`px-3 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-all ${
                                    viewMode === 'live' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                <Zap className="w-3 h-3" /> Live Monitor
                            </button>
                            <button 
                                onClick={() => setViewMode('full')}
                                className={`px-3 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-all ${
                                    viewMode === 'full' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                <List className="w-3 h-3" /> Full Data
                            </button>
                        </div>
                      )}
                  </div>

                  <div className="flex gap-2">
                    {fullExtractedText && (
                        <>
                          <button 
                            onClick={handleExport}
                            className="p-2 hover:bg-emerald-50 text-slate-500 hover:text-emerald-600 rounded-lg transition-colors flex items-center gap-2"
                            title="Download CSV"
                          >
                            <Download className="w-4 h-4" />
                            <span className="text-xs font-medium hidden sm:inline">Export CSV</span>
                          </button>
                          <button 
                            onClick={handleCopy}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-all relative"
                            title="Copy to Clipboard"
                          >
                            {isCopied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </>
                    )}
                  </div>
                </div>

                {/* Result Body */}
                <div className="flex-1 bg-white rounded-xl border border-slate-200 p-4 overflow-y-auto custom-scrollbar relative min-h-[400px]">
                    {status === ProcessingStatus.ERROR && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-white/90 z-30">
                             <div className="bg-red-50 p-4 rounded-full mb-4">
                                <AlertCircle className="w-8 h-8 text-red-500" />
                             </div>
                             <h3 className="text-lg font-semibold text-slate-800 mb-2">Processing Error</h3>
                             <p className="text-slate-500 max-w-xs mb-6">{errorMessage}</p>
                             <button onClick={() => setStatus(ProcessingStatus.IDLE)} className="text-indigo-600 font-medium hover:underline">Close & Try Again</button>
                        </div>
                    )}

                    {/* View Content */}
                    <div className="prose prose-sm max-w-none prose-table:border-collapse prose-table:border prose-table:border-slate-200 prose-th:bg-slate-50 prose-th:p-2 prose-td:p-2 prose-th:text-slate-700 prose-td:text-slate-600">
                        {viewMode === 'live' ? (
                            lastPageText ? (
                                <div>
                                    <div className="bg-blue-50 border border-blue-100 text-blue-800 px-3 py-2 rounded-lg text-xs mb-4 flex items-center gap-2">
                                        <Zap className="w-3 h-3" />
                                        Showing latest page only. Switch to "Full Data" to see everything.
                                    </div>
                                    <MarkdownRenderer content={lastPageText} />
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-400">
                                    <ScanLine className="w-8 h-8 mb-2 opacity-50" />
                                    <p className="text-sm">Waiting for data...</p>
                                </div>
                            )
                        ) : (
                            <MarkdownRenderer content={fullExtractedText || "**No data extracted yet.**"} />
                        )}
                    </div>
                    
                    {(status === ProcessingStatus.ENHANCING || status === ProcessingStatus.ANALYZING) && (
                       <div className="sticky bottom-0 mt-4 p-3 bg-indigo-50/95 border-t border-indigo-100 backdrop-blur rounded-b-lg flex items-center gap-3 text-indigo-700 text-sm animate-in slide-in-from-bottom-2">
                          <Loader2 className="w-4 h-4 animate-spin" /> 
                          <span className="font-medium">{progress?.statusMessage || "Processing..."}</span>
                       </div>
                    )}
                </div>
                
                {status === ProcessingStatus.COMPLETED && (
                     <div className="mt-4 flex justify-between items-center border-t border-slate-100 pt-4">
                        <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="w-3 h-3" /> Extraction Complete
                        </p>
                        <button 
                            onClick={resetState}
                            className="text-sm font-medium text-slate-600 hover:text-indigo-600 flex items-center gap-2 transition-colors"
                        >
                            <RefreshCw className="w-4 h-4" /> Process New Document
                        </button>
                     </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
