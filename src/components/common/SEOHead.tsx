import React from 'react';
import { useSEO, SEOConfig } from '../../hooks/useSEO';

export interface SEOHeadProps extends SEOConfig {
  children?: React.ReactNode;
}

/**
 * SEOHead Component
 * Declarative component for dynamic document head, meta tags, and structured data
 */
export const SEOHead: React.FC<SEOHeadProps> = ({ children, ...config }) => {
  useSEO(config);
  return children ? <>{children}</> : null;
};
