import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="ॲप इन्स्टॉल करा"
        className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#E8F3EF] text-[#0B5D46] text-[13px] font-bold inline-flex items-center gap-1.5 hover:bg-[#D8EBE4] cursor-pointer whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">ॲप इन्स्टॉल</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="होम स्क्रीनवर जोडा"
          className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#E8F3EF] text-[#0B5D46] text-[13px] font-bold inline-flex items-center gap-1.5 hover:bg-[#D8EBE4] cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">ॲप घ्या</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="बंद करा"
              onClick={() => setShowIOSGuide(false)}
              className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
            />
            <div className="relative w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-bold text-[#0F1F1B]">iPhone वर ॲप इन्स्टॉल करा</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="बंद करा"
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-[14px] text-[#334842] list-decimal list-inside">
                <li>
                  Safari मध्ये खालील{' '}
                  <span className="inline-flex items-center gap-1 font-bold text-[#0B5D46]">
                    <Share className="w-3.5 h-3.5" /> Share
                  </span>{' '}
                  बटणावर टॅप करा.
                </li>
                <li>
                  खाली स्क्रोल करून <strong>Add to Home Screen</strong> निवडा.
                </li>
                <li>
                  वर उजवीकडे <strong>Add</strong> वर क्लिक करा.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-12 rounded-xl bg-[#0B5D46] text-white font-bold text-[15px] hover:bg-[#084735] cursor-pointer"
              >
                समजले
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
