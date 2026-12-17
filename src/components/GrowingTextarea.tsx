import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

/** A text box that grows with its text. It cannot be dragged to resize. */
export default function GrowingTextarea({ rows = 2, onInput, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // newer browsers do this with CSS alone; measure by hand in the others
  const fit = () => {
    const box = ref.current;
    if (!box || CSS.supports('field-sizing', 'content')) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
  };
  useLayoutEffect(fit);
  return (
    <textarea
      {...props}
      ref={ref}
      rows={rows}
      className="input growing"
      // room for `rows` lines, plus padding and border, while still empty
      style={{ minHeight: `calc(${rows}lh + 18px)` }}
      onInput={(e) => { fit(); onInput?.(e); }}
    />
  );
}
