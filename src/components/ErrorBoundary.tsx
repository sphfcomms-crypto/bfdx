import React from 'react';
import { RotateCcw } from 'lucide-react';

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

  componentDidCatch(error: Error): void {
    console.error('Bellglass Arcade ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0A2247] p-6 text-white">
          <div className="pixar-plaque max-w-md w-full rounded-2xl bg-[#0F3978] border-2 border-[#F5BA3B] p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">
              Boardwalk Glitch Detected
            </h1>
            <p className="text-sm text-[#D9EAFF]">
              Something went wrong while syncing or rendering the arcade stage. Your local progress is safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pixar-btn-gold inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Arcade
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
