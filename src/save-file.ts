/** Gives the person a file to keep. */
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type })), a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
