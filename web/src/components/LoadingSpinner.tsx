import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-2" role="status">
      <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
