import { useState } from 'react';
import { IndianRupee } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-16 h-16 rounded-2xl',
  xl: 'w-20 h-20 rounded-3xl',
};

const ICON_SIZES = {
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-10 h-10',
};

export const BRAND_LOGO_SRC = '/src/assets/images/finance_brand_logo_1798288174938.jpg';
export const LOGIN_BANNER_SRC = '/src/assets/images/login_side_banner_1798288179016.jpg';

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-[#0B5D46] text-white flex items-center justify-center shrink-0 ring-1 ring-[#D4AF37]/40 ${className}`}
        aria-hidden="true"
      >
        <IndianRupee className={ICON_SIZES[size]} strokeWidth={2.25} />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} overflow-hidden bg-[#0B5D46] shrink-0 ring-1 ring-black/5 shadow-sm ${className}`}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt="सुरज पवार फायनान्स लोगो"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover scale-[1.55]"
      />
    </div>
  );
}
