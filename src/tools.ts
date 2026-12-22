import type { Catalog } from "./catalog.js";
import { ConjectureNotFoundError } from "./types.js";
import { normalizeConjectureNumber } from "./parse.js";
import type { SearchField } from "./types.js";

export interface ToolTextResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

function ok(payload: unknown): ToolTextResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
  };
}

function fail(message: string): ToolTextResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function handleListConjectures(
  catalog: Catalog,
  args: {
    status?: string;
    being_tested?: boolean;
    min_version?: number;
    limit?: number;
    offset?: number;
  },
): Promise<ToolTextResult> {
  try {
    const result = await catalog.listConjectures(args);
    return ok(result);
  } catch (error) {
    return fail(`Failed to list conjectures: ${errorMessage(error)}`);
  }
}

export async function handleGetConjecture(
  catalog: Catalog,
  args: {
    number: string | number;
    sections?: string[];
  },
): Promise<ToolTextResult> {
  try {
    const number = normalizeConjectureNumber(args.number);
    const result = await catalog.getConjecture({ number, sections: args.sections });
    return ok(result);
  } catch (error) {
    if (error instanceof ConjectureNotFoundError) {
      return fail(
        `Conjecture #${error.number} was not found. Catalog numbers have gaps (for example #3 and #16 are unused). Use list_conjectures or search_conjectures to find valid numbers.`,
      );
    }
    return fail(`Failed to get conjecture: ${errorMessage(error)}`);
  }
}

export async function handleSearchConjectures(
  catalog: Catalog,
  args: {
    query: string;
    fields?: SearchField[];
    status?: string;
    being_tested?: boolean;
    limit?: number;
  },
): Promise<ToolTextResult> {
  try {
    const result = await catalog.searchConjectures(args);
    return ok(result);
  } catch (error) {
    return fail(`Failed to search conjectures: ${errorMessage(error)}`);
  }
}
