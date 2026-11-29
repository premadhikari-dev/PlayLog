import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingAction?: ReactNode;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { className = "", error, id, label, leadingIcon, trailingAction, ...inputProps },
  ref,
) {
  const errorId = id ? `${id}-error` : undefined;

  return (
    <div className="field-group">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className={`input-shell ${error ? "input-shell-error" : ""} ${className}`.trim()}>
        {leadingIcon ? <span className="input-leading" aria-hidden="true">{leadingIcon}</span> : null}
        <input
          {...inputProps}
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : inputProps["aria-describedby"]}
          className="text-input"
        />
        {trailingAction ? <span className="input-trailing">{trailingAction}</span> : null}
      </div>
      {error ? <p className="field-error" id={errorId}>{error}</p> : null}
    </div>
  );
});
