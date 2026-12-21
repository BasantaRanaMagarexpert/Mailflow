import { Bold, Italic, Link2, List, ListOrdered, Quote, RemoveFormatting, Underline } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

const COMMANDS = [
  ['bold', Bold, 'Bold'], ['italic', Italic, 'Italic'], ['underline', Underline, 'Underline'],
  ['insertUnorderedList', List, 'Bulleted list'], ['insertOrderedList', ListOrdered, 'Numbered list'],
];

/**
 * Small rich-text editor on a contentEditable element. The server sanitizes whatever is
 * sent, so only safe formatting survives.
 */
export const RichTextEditor = forwardRef(function RichTextEditor({ initialHtml, onChange }, ref) {
  const area = useRef(null);
  const [active, setActive] = useState({});

  useEffect(() => { area.current.innerHTML = initialHtml || ''; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    getHtml: () => area.current.innerHTML,
    focus: () => area.current.focus(),
    isEmpty: () => !area.current.textContent.trim() && !area.current.querySelector('a,li,blockquote'),
  }));

  useEffect(() => {
    const update = () => {
      if (!area.current?.contains(document.getSelection()?.anchorNode)) return;
      setActive(Object.fromEntries(COMMANDS.map(([command]) => [command, document.queryCommandState(command)])));
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, []);

  const run = (command, value) => {
    area.current.focus();
    document.execCommand(command, false, value);
    onChange();
  };

  function addLink() {
    const url = window.prompt('Link address (for example https://example.com)');
    if (!url) return;
    const clean = /^(https?:\/\/|mailto:)/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    run('createLink', clean);
  }

  return (
    <div className="editor">
      <div className="editor__bar" role="toolbar" aria-label="Formatting">
        {COMMANDS.map(([command, Icon, label]) => (
          <button key={command} type="button" className={active[command] ? 'is-on' : ''} aria-label={label} title={label} aria-pressed={Boolean(active[command])}
            onMouseDown={(e) => e.preventDefault()} onClick={() => run(command)}><Icon size={17} /></button>
        ))}
        <button type="button" aria-label="Quote" title="Quote" onMouseDown={(e) => e.preventDefault()} onClick={() => run('formatBlock', 'blockquote')}><Quote size={17} /></button>
        <button type="button" aria-label="Insert link" title="Insert link" onMouseDown={(e) => e.preventDefault()} onClick={addLink}><Link2 size={17} /></button>
        <button type="button" aria-label="Clear formatting" title="Clear formatting" onMouseDown={(e) => e.preventDefault()} onClick={() => run('removeFormat')}><RemoveFormatting size={17} /></button>
      </div>
      <div ref={area} className="editor__area mail-body" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message body"
        onInput={onChange}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
        }} />
    </div>
  );
});
