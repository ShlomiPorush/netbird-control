import { useState } from 'react';

export function useReturnFocusToOpener() {
  const [[opener, dialogBehind]] = useState(() => [document.activeElement, document.activeElement?.closest('[role="dialog"]')]);
  return (event: Event) => {
    const target = opener?.isConnected ? opener : dialogBehind;
    if (target instanceof HTMLElement && target !== document.body && target.isConnected) {
      event.preventDefault();
      target.focus();
    }
  };
}
