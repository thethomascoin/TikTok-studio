
import React from 'react';
import { LogEntry } from '../types';

interface LogViewerProps {
  logs: LogEntry[];
}

export const LogViewer: React.FC<LogViewerProps> = ({ logs }) => {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="bg-black/80 rounded-xl border border-gray-800 p-4 font-mono text-xs h-64 overflow-y-auto" ref={scrollRef}>
      <div className="flex items-center gap-2 mb-3 sticky top-0 bg-black/80 pb-2 border-b border-gray-800">
        <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <span className="text-gray-400 uppercase tracking-widest font-bold">Agent Runtime Logs</span>
      </div>
      <div className="space-y-1">
        {logs.map((log, i) => (
          <div key={i} className="flex gap-2">
            <span className="text-gray-600">[{log.timestamp}]</span>
            <span className={
              log.type === 'success' ? 'text-green-400' :
              log.type === 'error' ? 'text-red-400' :
              log.type === 'warning' ? 'text-yellow-400' : 'text-blue-400'
            }>
              {log.message}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
