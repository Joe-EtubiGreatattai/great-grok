import { copyText } from '../format.js';

export default function CopyButton({ value, label = 'Copy', copiedMessage = 'Copied to clipboard', onCopied, className = 'btn btn-ghost btn-sm' }) {
  async function handleClick() {
    const ok = await copyText(value);
    onCopied?.(ok ? copiedMessage : 'Copy failed — select it manually');
  }

  return (
    <button type="button" className={className} onClick={handleClick}>
      {label}
    </button>
  );
}
