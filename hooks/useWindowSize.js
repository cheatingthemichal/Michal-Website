// hooks/useWindowSize.js
import { useState, useEffect } from 'react';

const useWindowSize = () => {
  const isClient = typeof window === 'object';

  const getSize = () => ({
    width: isClient ? window.innerWidth : undefined,
    height: isClient ? window.innerHeight : undefined,
  });

  const [windowSize, setWindowSize] = useState(getSize);

  useEffect(() => {
    if (!isClient) return undefined;

    const publish = () => {
      const next = getSize();
      setWindowSize((prev) => (
        prev.width === next.width && prev.height === next.height ? prev : next
      ));
    };

    publish();
    window.addEventListener('resize', publish);
    return () => window.removeEventListener('resize', publish);
  }, [isClient]);

  return windowSize;
};

export default useWindowSize;
