import { useState } from "react";
import { AudioLines } from "lucide-react";

interface BrandIconProps {
  className?: string;
}

const BRAND_ICON_SRC = "/src/assets/images/my_somleng_icon_1797952913918.jpg";

export function BrandIcon({ className = "w-8 h-8 rounded-lg" }: BrandIconProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center bg-[#3A2215] text-[#D8A473] shrink-0 ${className}`}
      >
        <AudioLines className="w-[58%] h-[58%]" />
      </span>
    );
  }

  return (
    <img
      src={BRAND_ICON_SRC}
      alt="My-Somleng icon"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-cover shrink-0 border border-[#E5DDD5]/60 dark:border-[#4A3629]/70 ${className}`}
    />
  );
}
