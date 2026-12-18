import { useState } from "react";
import { Package } from "lucide-react";

const FALLBACK_IMAGE = "/product-images/product-fallback.svg";

const ProductImageContent = ({
  src,
  alt,
  className,
  fallbackClassName,
  iconClassName
}) => {
  const [showFallback, setShowFallback] = useState(!src);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  if (fallbackFailed) {
    return (
      <div className={fallbackClassName} aria-label={alt || "Product image unavailable"}>
        <Package className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={showFallback ? FALLBACK_IMAGE : src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (showFallback) {
          setFallbackFailed(true);
        } else {
          setShowFallback(true);
        }
      }}
      className={className}
    />
  );
};

export const SafeProductImage = ({
  src,
  alt = "",
  className = "h-12 w-12 rounded-lg object-cover",
  fallbackClassName = "flex h-12 w-12 items-center justify-center rounded-lg bg-primary-50 text-primary-600",
  iconClassName = "h-5 w-5"
}) => (
  <ProductImageContent
    key={src || "missing-product-image"}
    src={src}
    alt={alt}
    className={className}
    fallbackClassName={fallbackClassName}
    iconClassName={iconClassName}
  />
);
