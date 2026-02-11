
import React, { useState, useRef, useEffect } from 'react';
import { WorkflowStep, VideoProject, Scene, LogEntry } from './types';
import { GeminiService } from './services/geminiService';
import { LogViewer } from './components/LogViewer';
import { ProgressBar } from './components/ProgressBar';
import JSZip from 'jszip';

const App: React.FC = () => {
  const [step, setStep] = useState<WorkflowStep>(WorkflowStep.IDLE);
  const [topic, setTopic] = useState('');
  const [project, setProject] = useState<VideoProject | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [progress, setProgress] = useState(0);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(-1);
  const [isRendering, setIsRendering] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [phaseMessage, setPhaseMessage] = useState('');
  const [productInfo, setProductInfo] = useState('');
  const [screenshot, setScreenshot] = useState<{ data: string, mimeType: string, preview: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const serviceRef = useRef<GeminiService>(new GeminiService());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const frameIdRef = useRef<number | null>(null);

  const addLog = (message: string, type: LogEntry['type'] = 'info') => {
    setLogs(prev => [...prev, {
      timestamp: new Date().toLocaleTimeString(),
      message,
      type
    }]);
  };

  useEffect(() => {
    return () => {
      if (frameIdRef.current) cancelAnimationFrame(frameIdRef.current);
    };
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = (event.target?.result as string).split(',')[1];
      setScreenshot({
        data: base64,
        mimeType: file.type,
        preview: URL.createObjectURL(file)
      });
      addLog("Visual reference locked.", "success");
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadProject = async () => {
    setIsZipping(true);
    addLog("Bundling source files...", "info");
    try {
      const zip = new JSZip();
      
      // Fetch current file contents (simulated for export)
      const fetchFile = async (path: string) => {
        const response = await fetch(path);
        return response.text();
      };

      // Add project structure
      zip.file("index.html", await fetchFile("index.html"));
      zip.file("index.tsx", await fetchFile("index.tsx"));
      zip.file("App.tsx", await fetchFile("App.tsx"));
      zip.file("types.ts", await fetchFile("types.ts"));
      zip.file("metadata.json", await fetchFile("metadata.json"));
      zip.file("DEVELOPER_HANDOVER.md", await fetchFile("DEVELOPER_HANDOVER.md"));
      
      const components = zip.folder("components");
      components?.file("LogViewer.tsx", await fetchFile("components/LogViewer.tsx"));
      components?.file("ProgressBar.tsx", await fetchFile("components/ProgressBar.tsx"));
      
      const services = zip.folder("services");
      services?.file("geminiService.ts", await fetchFile("services/geminiService.ts"));
      
      const utils = zip.folder("utils");
      utils?.file("audioUtils.ts", await fetchFile("utils/audioUtils.ts"));

      const content = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ugc-studio-source.zip";
      a.click();
      
      addLog("Source export successful.", "success");
    } catch (err) {
      addLog("Failed to bundle project.", "error");
    } finally {
      setIsZipping(false);
    }
  };

  const startWorkflow = async () => {
    if (!topic.trim()) {
      addLog("Product URL required.", "warning");
      return;
    }

    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      setStep(WorkflowStep.BRAINSTORMING);
      setProgress(5);
      setPhaseMessage("Analyzing Product via Flash Engine...");
      addLog(`Commencing research sequence for: ${topic.substring(0, 40)}...`);

      const { scenes: scenesData, productInfo: pInfo } = await serviceRef.current.generateScript(
        topic, 
        screenshot ? { data: screenshot.data, mimeType: screenshot.mimeType } : undefined
      );
      
      setProductInfo(pInfo);
      addLog(`Research complete. Hardware profile initialized.`, "success");

      const initialScenes: Scene[] = scenesData.map((s) => ({
        id: `scene-${Math.random().toString(36).substr(2, 9)}`,
        hook: '',
        text: s.text || '',
        visualPrompt: s.visualPrompt || '',
        motionType: (s.motionType as any) || 'zoom-in',
        status: 'pending'
      }));
      setProject({ topic, scenes: initialScenes });
      setProgress(15);

      setStep(WorkflowStep.ASSET_GENERATION);
      const updatedScenes = [...initialScenes];
      for (let i = 0; i < updatedScenes.length; i++) {
        updatedScenes[i].status = 'generating';
        setProject(p => p ? { ...p, scenes: [...updatedScenes] } : null);
        
        setPhaseMessage(`Generating Frame ${i+1} of ${updatedScenes.length}...`);
        updatedScenes[i].image = await serviceRef.current.generateImage(updatedScenes[i].visualPrompt, pInfo);
        
        setPhaseMessage(`Synthesizing Audio Segment ${i+1}...`);
        updatedScenes[i].audioBuffer = await serviceRef.current.generateTTS(updatedScenes[i].text, audioCtxRef.current!);

        updatedScenes[i].status = 'ready';
        setProject(p => p ? { ...p, scenes: [...updatedScenes] } : null);
        setProgress(15 + (i + 1) * (85 / updatedScenes.length));
      }

      setStep(WorkflowStep.COMPLETE);
      setProgress(100);
      setPhaseMessage("Synthesis Finalized.");
      addLog("All production assets synthesized.", 'success');
    } catch (err: any) {
      addLog(`Production Interrupted: ${err.message}`, 'error');
      setStep(WorkflowStep.IDLE);
    }
  };

  const renderAndExport = async () => {
    if (!project || !canvasRef.current || !audioCtxRef.current) return;
    setIsRendering(true);
    addLog("Initiating Export Stream...", "info");

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const stream = canvas.captureStream(30);
    const audioDest = audioCtxRef.current.createMediaStreamDestination();
    const combinedStream = new MediaStream([
      ...stream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);

    recordedChunksRef.current = [];
    recorderRef.current = new MediaRecorder(combinedStream, { mimeType: 'video/webm;codecs=vp9,opus' });
    recorderRef.current.ondataavailable = (e) => e.data.size > 0 && recordedChunksRef.current.push(e.data);
    
    recorderRef.current.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `ugc_production_${Date.now()}.webm`; a.click();
      setIsRendering(false);
      addLog("Export complete.", "success");
    };

    recorderRef.current.start();

    for (let i = 0; i < project.scenes.length; i++) {
      setCurrentSceneIndex(i);
      const scene = project.scenes[i];
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = scene.image!;
      await new Promise((res) => { img.onload = res; img.onerror = res; });

      const startTime = Date.now();
      const duration = (scene.audioBuffer?.duration || 4) * 1000;
      
      if (scene.audioBuffer) {
        const source = audioCtxRef.current.createBufferSource();
        source.buffer = scene.audioBuffer;
        source.connect(audioDest);
        source.connect(audioCtxRef.current.destination);
        source.start();
      }

      const draw = () => {
        const p = Math.min((Date.now() - startTime) / duration, 1);
        ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.save();
        let s = 1.1; let x = 0;
        if (scene.motionType === 'zoom-in') s = 1.0 + (p * 0.1);
        else if (scene.motionType === 'zoom-out') s = 1.15 - (p * 0.1);
        else if (scene.motionType === 'pan-left') x = -p * 40;
        else if (scene.motionType === 'pan-right') x = p * 40 - 20;

        const w = canvas.width * s; const h = canvas.height * s;
        ctx.drawImage(img, (canvas.width - w) / 2 + x, (canvas.height - h) / 2, w, h);
        ctx.restore();

        const g = ctx.createLinearGradient(0, canvas.height * 0.7, 0, canvas.height);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.95)');
        ctx.fillStyle = g; ctx.fillRect(0, canvas.height * 0.7, canvas.width, canvas.height * 0.3);

        ctx.fillStyle = '#22c55e'; ctx.font = 'bold 28px Space Grotesk';
        ctx.fillText('@automated_node_71', 50, canvas.height - 240);
        
        ctx.fillStyle = '#fff'; ctx.font = '500 22px Space Grotesk';
        wrapText(ctx, scene.text, 50, canvas.height - 190, canvas.width - 100, 32);

        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1;
        ctx.strokeRect(40, canvas.height - 110, canvas.width - 80, 80);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.05)'; ctx.fillRect(40, canvas.height - 110, canvas.width - 80, 80);
        
        ctx.fillStyle = '#22c55e'; ctx.font = 'bold 14px JetBrains Mono';
        ctx.fillText('NVIDIA ACCELERATED • FLASH ENGINE v3', 60, canvas.height - 62);

        if (p < 1) frameIdRef.current = requestAnimationFrame(draw);
      };
      draw();
      await new Promise(r => setTimeout(r, duration));
    }
    recorderRef.current.stop();
  };

  return (
    <div className="min-h-screen pb-20 bg-[#020617] text-slate-100 selection:bg-green-500/30 font-['Space_Grotesk']">
      <nav className="glass sticky top-0 z-50 py-4 px-8 border-b border-green-500/10 flex justify-between items-center nvidia-glow">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-green-500 rounded flex items-center justify-center font-black text-xl text-black shadow-lg shadow-green-500/30">N</div>
          <h1 className="text-lg font-bold tracking-tighter uppercase">UGC ENGINE <span className="text-green-500">v2.1</span></h1>
        </div>
        <div className="flex items-center gap-6">
          <button 
            onClick={handleDownloadProject}
            disabled={isZipping}
            className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-green-500 transition-colors"
          >
            <svg className={`w-3 h-3 ${isZipping ? 'animate-bounce' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" strokeWidth="2" /></svg>
            {isZipping ? 'Zipping...' : 'Download Source (.ZIP)'}
          </button>
          <div className="flex items-center gap-3 border-l border-white/10 pl-6">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse shadow-[0_0_8px_#22c55e]" />
            <span className="text-[10px] text-green-500 font-black uppercase tracking-widest mono">System Online</span>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 mt-10">
        <div className="lg:col-span-4 space-y-6">
          <div className="glass rounded p-8 space-y-6 nvidia-border">
            <div className="space-y-4">
               <div className="space-y-2">
                 <h2 className="text-[10px] font-black uppercase tracking-widest text-green-500/40">Product Context</h2>
                 <textarea 
                   value={topic}
                   onChange={(e) => setTopic(e.target.value)}
                   placeholder="Enter Product URL..."
                   className="w-full h-24 bg-black/50 border border-slate-800 rounded p-4 text-xs focus:ring-1 focus:ring-green-500 focus:outline-none transition-all mono"
                   disabled={step !== WorkflowStep.IDLE && step !== WorkflowStep.COMPLETE}
                 />
               </div>

               <div className="space-y-2">
                 <h2 className="text-[10px] font-black uppercase tracking-widest text-green-500/40">Visual Grounding</h2>
                 <input type="file" ref={fileInputRef} onChange={handleImageUpload} className="hidden" accept="image/*" />
                 <button 
                   onClick={() => fileInputRef.current?.click()}
                   className={`w-full py-4 border border-dashed rounded flex flex-col items-center justify-center gap-2 transition-all ${screenshot ? 'border-green-500/50 bg-green-500/10' : 'border-slate-800 hover:border-slate-700'}`}
                 >
                   {screenshot ? (
                     <div className="flex items-center gap-3 px-4">
                       <img src={screenshot.preview} className="w-8 h-8 object-cover rounded border border-green-500/30" />
                       <span className="text-[10px] font-bold text-green-500 uppercase mono">Reference Active</span>
                     </div>
                   ) : (
                     <div className="flex flex-col items-center gap-1">
                       <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" strokeWidth="2" /></svg>
                       <span className="text-[9px] text-slate-600 font-bold uppercase tracking-widest">Attach Screenshot</span>
                     </div>
                   )}
                 </button>
               </div>
            </div>

            <button 
              onClick={startWorkflow}
              disabled={(step !== WorkflowStep.IDLE && step !== WorkflowStep.COMPLETE) || !topic.trim() || isRendering}
              className="w-full bg-slate-800 hover:bg-green-500 hover:text-black disabled:bg-slate-900 disabled:text-slate-700 font-bold py-5 rounded transition-all uppercase tracking-widest text-[10px]"
            >
              Start Build
            </button>
            
            {step === WorkflowStep.COMPLETE && (
              <button 
                onClick={renderAndExport}
                disabled={isRendering}
                className="w-full bg-green-500 text-black hover:bg-green-400 font-bold py-5 rounded transition-all flex items-center justify-center gap-3 uppercase tracking-widest text-[10px] shadow-[0_0_20px_rgba(34,197,94,0.3)]"
              >
                {isRendering ? "Rendering..." : "Export Video"}
              </button>
            )}
          </div>

          <LogViewer logs={logs} />
        </div>

        <div className="lg:col-span-8 space-y-8">
          {step !== WorkflowStep.IDLE && step !== WorkflowStep.COMPLETE && <ProgressBar progress={progress} label={phaseMessage} />}
          
          <div className="flex flex-col items-center">
            <canvas ref={canvasRef} width={720} height={1280} className="hidden" />
            <div className="w-[380px] aspect-[9/16] bg-black rounded-[45px] border-[10px] border-[#0f172a] relative overflow-hidden shadow-2xl ring-1 ring-green-500/20">
              {currentSceneIndex !== -1 && project?.scenes[currentSceneIndex]?.image ? (
                <div className="w-full h-full relative">
                  <img src={project.scenes[currentSceneIndex].image} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 flex flex-col justify-end p-8 bg-gradient-to-t from-black via-transparent to-transparent">
                    <div className="mb-14 space-y-3">
                       <p className="text-green-500 font-black text-xs mono">@automated_node_71</p>
                       <p className="text-white text-xs leading-relaxed font-medium drop-shadow-xl">{project.scenes[currentSceneIndex].text}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-14 text-center bg-[#020617]">
                   <div className="w-24 h-24 rounded-full bg-green-500/5 flex items-center justify-center mb-10 border border-green-500/10">
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-ping" />
                   </div>
                   <h4 className="text-[10px] text-slate-700 font-bold uppercase tracking-[0.5em] mono">Production Standby</h4>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(' '); let line = '';
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    if (ctx.measureText(testLine).width > maxWidth && n > 0) {
      ctx.fillText(line, x, y); line = words[n] + ' '; y += lineHeight;
    } else line = testLine;
  }
  ctx.fillText(line, x, y);
}

export default App;
