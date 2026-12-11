import React from 'react';
import { AlertTriangle, ArrowRight, RotateCcw } from 'lucide-react';

interface GameErrorBoundaryProps {
  titleAr?: string;
  onExitToHub?: () => void;
  children: React.ReactNode;
}

interface GameErrorBoundaryState {
  hasError: boolean;
  errorMsg: string;
}

export class GameErrorBoundary extends React.Component<
  GameErrorBoundaryProps,
  GameErrorBoundaryState
> {
  public state: GameErrorBoundaryState = {
    hasError: false,
    errorMsg: '',
  };

  public static getDerivedStateFromError(error: unknown): GameErrorBoundaryState {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'حدث خطأ غير متوقع أثناء تشغيل المشهد.';
    return { hasError: true, errorMsg: msg };
  }

  public componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[Shaashboon ErrorBoundary]', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMsg: '' });
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="w-full h-full bg-slate-950 text-white flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full bg-slate-900 border-2 border-rose-500/70 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-lg font-black text-white">
            {this.props.titleAr || 'تعذر تحميل هذه الشاشة'}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            {this.state.errorMsg || 'حدث عطل مؤقت في الرسومات أو المشهد.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
            {this.props.onExitToHub && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMsg: '' });
                  this.props.onExitToHub?.();
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للقائمة الرئيسية</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
