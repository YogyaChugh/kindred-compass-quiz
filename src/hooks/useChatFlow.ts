import { useEffect, useRef } from 'react';

export function useChatFlow(startFlow: () => void) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startFlow();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
