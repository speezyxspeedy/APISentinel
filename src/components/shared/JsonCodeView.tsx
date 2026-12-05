import React, { useMemo } from 'react';

interface JsonCodeViewProps {
  data: unknown;
  maxHeightClass?: string;
}

interface Token {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  text: string;
}

function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  const regex =
    /("(?:\\.|[^"\\])*")(\s*:)?|(\btrue\b|\bfalse\b)|(\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'punct', text: line.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      if (match[2] !== undefined) {
        tokens.push({ type: 'key', text: match[1] });
        tokens.push({ type: 'punct', text: match[2] });
      } else {
        tokens.push({ type: 'string', text: match[1] });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'boolean', text: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'null', text: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: 'number', text: match[5] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'punct', text: line.slice(lastIndex) });
  }
  return tokens;
}

const TOKEN_CLASSES: Record<Token['type'], string> = {
  key: 'text-sky-700 dark:text-sky-300',
  string: 'text-emerald-700 dark:text-emerald-400',
  number: 'text-amber-700 dark:text-amber-300',
  boolean: 'text-violet-700 dark:text-violet-400',
  null: 'text-zinc-500 dark:text-zinc-400 italic',
  punct: 'text-zinc-600 dark:text-zinc-400',
};

export const JsonCodeView: React.FC<JsonCodeViewProps> = ({
  data,
  maxHeightClass = 'max-h-[420px]',
}) => {
  const lines = useMemo(() => {
    try {
      const formatted = JSON.stringify(data, null, 2);
      return formatted.split('\n');
    } catch {
      return [String(data)];
    }
  }, [data]);

  const isLarge = lines.length > 600;

  if (isLarge) {
    return (
      <pre
        className={`font-mono text-xs leading-relaxed p-4 overflow-auto text-zinc-800 dark:text-zinc-200 ${maxHeightClass}`}
      >
        {lines.join('\n')}
      </pre>
    );
  }

  return (
    <div className={`overflow-auto font-mono text-xs leading-6 ${maxHeightClass}`}>
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => {
            const tokens = tokenizeJsonLine(line);
            return (
              <tr key={idx} className="hover:bg-zinc-100/70 dark:hover:bg-white/[0.02]">
                <td className="select-none w-10 px-3 text-right text-zinc-400 dark:text-zinc-600 tabular-nums align-top">
                  {idx + 1}
                </td>
                <td className="pr-4 whitespace-pre-wrap break-all">
                  {tokens.map((tok, tIdx) => (
                    <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                      {tok.text}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
