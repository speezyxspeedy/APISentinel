import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { SchemaPreset, SchemaValidationResult } from '../../types/sentinel';
import {
  generateSchemaFromJson,
  validateJsonAgainstSchema,
} from '../../utils/schemaValidator';

interface SchemaValidatorViewProps {
  presets: SchemaPreset[];
  incomingJson?: string | null;
  onConsumeIncomingJson: () => void;
}

export const SchemaValidatorView: React.FC<SchemaValidatorViewProps> = ({
  presets,
  incomingJson,
  onConsumeIncomingJson,
}) => {
  const defaultPreset = presets[1] ?? presets[0];

  const [jsonInput, setJsonInput] = useState<string>(
    defaultPreset?.jsonInput ??
      JSON.stringify({ id: 1, title: 'Sample', status: 'active' }, null, 2)
  );
  const [schemaInput, setSchemaInput] = useState<string>(
    defaultPreset?.schemaInput ??
      JSON.stringify(
        {
          type: 'object',
          required: ['id', 'title', 'status'],
          properties: {
            id: { type: 'integer' },
            title: { type: 'string' },
            status: { type: 'string', enum: ['active', 'archived'] },
          },
        },
        null,
        2
      )
  );

  const [result, setResult] = useState<SchemaValidationResult | null>(() =>
    validateJsonAgainstSchema(
      defaultPreset?.jsonInput ?? '{}',
      defaultPreset?.schemaInput ?? '{}'
    )
  );

  useEffect(() => {
    if (incomingJson) {
      setJsonInput(incomingJson);
      try {
        const parsed = JSON.parse(incomingJson);
        const inferred = JSON.stringify(generateSchemaFromJson(parsed), null, 2);
        setSchemaInput(inferred);
        setResult(validateJsonAgainstSchema(incomingJson, inferred));
      } catch {
        setResult(validateJsonAgainstSchema(incomingJson, schemaInput));
      }
      onConsumeIncomingJson();
    }
  }, [incomingJson, onConsumeIncomingJson, schemaInput]);

  const handleValidate = () => {
    setResult(validateJsonAgainstSchema(jsonInput, schemaInput));
  };

  const handleLoadPreset = (preset: SchemaPreset) => {
    setJsonInput(preset.jsonInput);
    setSchemaInput(preset.schemaInput);
    setResult(validateJsonAgainstSchema(preset.jsonInput, preset.schemaInput));
  };

  const handleFormatBoth = () => {
    let nextJson = jsonInput;
    let nextSchema = schemaInput;
    try {
      nextJson = JSON.stringify(JSON.parse(jsonInput), null, 2);
      setJsonInput(nextJson);
    } catch {
      // Keep raw so validation reports syntax error
    }
    try {
      nextSchema = JSON.stringify(JSON.parse(schemaInput), null, 2);
      setSchemaInput(nextSchema);
    } catch {
      // Keep raw
    }
  };

  const handleGenerateSchema = () => {
    try {
      const parsed = JSON.parse(jsonInput);
      const generated = JSON.stringify(generateSchemaFromJson(parsed), null, 2);
      setSchemaInput(generated);
      setResult(validateJsonAgainstSchema(jsonInput, generated));
    } catch (err) {
      setResult({
        valid: false,
        errors: [],
        checkedNodes: 0,
        parseError: `Cannot infer schema — response JSON is invalid: ${
          err instanceof Error ? err.message : 'Syntax error'
        }`,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            JSON Schema Validator
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Validate API responses against JSON Schema contracts (type, required, properties, items, enum, bounds, formats).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleLoadPreset(preset)}
              className="px-3 py-1.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
            >
              {preset.name}
            </button>
          ))}
          <button
            type="button"
            onClick={handleFormatBoth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Format
          </button>
          <button
            type="button"
            onClick={handleValidate}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Validate Response
          </button>
        </div>
      </div>

      {/* Dual Editors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-[#222630] flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Actual JSON Response
            </span>
            <button
              type="button"
              onClick={handleGenerateSchema}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Infer Schema
            </button>
          </div>
          <textarea
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            rows={14}
            spellCheck={false}
            aria-label="Actual JSON Response"
            className="w-full flex-1 p-4 font-mono text-xs leading-relaxed bg-zinc-50 dark:bg-[#0C0D10] text-zinc-900 dark:text-zinc-100 focus:outline-none resize-y"
          />
        </div>

        <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-[#222630] flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Expected JSON Schema
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
              type · required · properties · items · enum
            </span>
          </div>
          <textarea
            value={schemaInput}
            onChange={(e) => setSchemaInput(e.target.value)}
            rows={14}
            spellCheck={false}
            aria-label="Expected JSON Schema"
            className="w-full flex-1 p-4 font-mono text-xs leading-relaxed bg-zinc-50 dark:bg-[#0C0D10] text-zinc-900 dark:text-zinc-100 focus:outline-none resize-y"
          />
        </div>
      </div>

      {/* Validation Results Panel */}
      {result && (
        <section className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-[#222630] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {result.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    Schema Validation Passed
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                    {result.parseError || result.schemaError
                      ? 'JSON Syntax Error'
                      : `Validation Failed (${result.errors.length} ${
                          result.errors.length === 1 ? 'issue' : 'issues'
                        })`}
                  </span>
                </>
              )}
            </div>

            <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              Nodes checked: {result.checkedNodes} · Errors: {result.errors.length}
            </div>
          </div>

          {(result.parseError || result.schemaError) && (
            <div className="p-4 text-xs font-mono text-red-600 dark:text-red-400 bg-red-500/8">
              {result.parseError || result.schemaError}
            </div>
          )}

          {result.valid && (
            <div className="p-5 text-xs text-zinc-600 dark:text-zinc-400">
              All {result.checkedNodes} evaluated fields conform to the expected JSON Schema contract with zero missing properties or type mismatches.
            </div>
          )}

          {!result.valid && result.errors.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-[#222630] text-[11px] text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 pl-5 pr-3">Field Path</th>
                    <th className="py-2.5 px-3">Rule</th>
                    <th className="py-2.5 px-3">Expected</th>
                    <th className="py-2.5 px-3">Actual</th>
                    <th className="py-2.5 pl-3 pr-5">Error Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-[#222630]">
                  {result.errors.map((err, index) => (
                    <tr key={`${err.path}-${err.keyword}-${index}`}>
                      <td className="py-2.5 pl-5 pr-3 font-mono font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {err.path}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-red-600 dark:text-red-400 whitespace-nowrap">
                        {err.keyword}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-300">
                        {err.expected ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-300">
                        {err.actual ?? '—'}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-zinc-700 dark:text-zinc-300">
                        {err.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
