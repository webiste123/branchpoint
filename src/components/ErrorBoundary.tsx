import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = parsed.error;
        }
      } catch {}

      return (
        <div className="min-h-screen bg-[#FFF9F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border-2 border-[#F2D5C7] rounded-3xl p-6 text-center space-y-4 shadow-lg">
            <h1 className="font-display text-2xl font-bold text-[#B8542C]">
              Something went wrong
            </h1>
            <p className="text-sm text-slate-600 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
