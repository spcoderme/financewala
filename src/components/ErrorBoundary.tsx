import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'काहीतरी तांत्रिक अडचण आली आहे.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = 'डेटा लोड करताना किंवा सेव्ह करताना अडचण आली. कृपया पुन्हा प्रयत्न करा.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (typeof parsed?.error === 'string' && parsed.error.includes('Missing or insufficient permissions')) {
          friendly = 'या माहितीसाठी आपल्या खात्याला परवानगी नाही किंवा प्लॅनची मुदत संपली आहे.';
        }
      } catch {
        // Keep friendly Marathi message
      }

      return (
        <div className="min-h-dvh bg-[#F6F8F7] flex items-center justify-center p-5">
          <div className="max-w-md w-full bg-white border border-[#E2E8E5] rounded-3xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#0F1F1B]">अडचण आली</h1>
            <p className="text-[14px] text-[#52645F] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-12 rounded-xl bg-[#0B5D46] text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:bg-[#084735] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ॲप पुन्हा सुरू करा</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
