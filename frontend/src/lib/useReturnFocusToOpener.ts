import { useState } from 'react';

export function useReturnFocusToOpener() {
  const [opener] = useState(() => document.activeElement);
  return (event: Event) => {
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
      event.preventDefault();
      opener.focus();
    }
  };
}
