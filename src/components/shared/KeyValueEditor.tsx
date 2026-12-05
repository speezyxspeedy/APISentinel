import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { KeyValuePair } from '../../types/sentinel';
import { createId } from '../../utils/httpClient';

interface KeyValueEditorProps {
  items: KeyValuePair[];
  onChange: (next: KeyValuePair[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  addLabel?: string;
  emptyHint?: string;
}

export const KeyValueEditor: React.FC<KeyValueEditorProps> = ({
  items,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  addLabel = 'Add Row',
  emptyHint = 'No entries configured.',
}) => {
  const handleAdd = () => {
    onChange([
      ...items,
      { id: createId('kv'), key: '', value: '', enabled: true },
    ]);
  };

  const handleUpdate = (id: string, field: keyof KeyValuePair, val: string | boolean) => {
    onChange(
      items.map((item) => (item.id === id ? { ...item, [field]: val } : item))
    );
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-2">
      {items.length === 0 ? (
        <div className="flex items-center justify-between py-4 px-3 border border-dashed border-zinc-300 dark:border-[#262B38] rounded-md text-xs text-zinc-500 dark:text-zinc-400">
          <span>{emptyHint}</span>
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {addLabel}
          </button>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-[#222630] rounded-md overflow-hidden">
          <div className="grid grid-cols-[36px_1fr_1fr_36px] bg-zinc-50 dark:bg-[#14171F] border-b border-zinc-200 dark:border-[#222630] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <div className="px-2 py-2 text-center">On</div>
            <div className="px-2.5 py-2 border-l border-zinc-200 dark:border-[#222630]">Key</div>
            <div className="px-2.5 py-2 border-l border-zinc-200 dark:border-[#222630]">Value</div>
            <div className="px-2 py-2 border-l border-zinc-200 dark:border-[#222630]" />
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
            {items.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-[36px_1fr_1fr_36px] items-center bg-white dark:bg-[#0F1116]"
              >
                <div className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) => handleUpdate(item.id, 'enabled', e.target.checked)}
                    aria-label={`Toggle ${item.key || 'row'}`}
                    className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>
                <input
                  type="text"
                  value={item.key}
                  onChange={(e) => handleUpdate(item.id, 'key', e.target.value)}
                  placeholder={keyPlaceholder}
                  className={`w-full px-2.5 py-2 text-xs font-mono bg-transparent border-l border-zinc-200 dark:border-[#222630] focus:outline-none focus:bg-blue-500/5 ${
                    item.enabled
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-400 dark:text-zinc-600 line-through'
                  }`}
                />
                <input
                  type="text"
                  value={item.value}
                  onChange={(e) => handleUpdate(item.id, 'value', e.target.value)}
                  placeholder={valuePlaceholder}
                  className={`w-full px-2.5 py-2 text-xs font-mono bg-transparent border-l border-zinc-200 dark:border-[#222630] focus:outline-none focus:bg-blue-500/5 ${
                    item.enabled
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-400 dark:text-zinc-600 line-through'
                  }`}
                />
                <div className="flex items-center justify-center border-l border-zinc-200 dark:border-[#222630]">
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    aria-label="Remove row"
                    className="p-1.5 text-zinc-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="px-2.5 py-1.5 bg-zinc-50 dark:bg-[#14171F] border-t border-zinc-200 dark:border-[#222630]">
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {addLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
