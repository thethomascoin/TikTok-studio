
export enum WorkflowStep {
  IDLE = 'IDLE',
  BRAINSTORMING = 'BRAINSTORMING',
  SCRIPTING = 'SCRIPTING',
  ASSET_GENERATION = 'ASSET_GENERATION',
  COMPILING = 'COMPILING',
  COMPLETE = 'COMPLETE'
}

export interface Scene {
  id: string;
  hook: string;
  text: string;
  visualPrompt: string;
  image?: string;
  motionType?: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
  audioBuffer?: AudioBuffer;
  status: 'pending' | 'generating' | 'ready' | 'error';
}

export interface VideoProject {
  topic: string;
  scenes: Scene[];
}

export interface LogEntry {
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}
