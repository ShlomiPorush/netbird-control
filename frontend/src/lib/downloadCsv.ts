export function downloadCsvText(text: string, fileName: string) {
  const el = document.createElement('a');
  el.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  el.download = fileName;
  el.click();
  URL.revokeObjectURL(el.href);
}
